import bcrypt from "bcryptjs";

import { getCanonicalOrigin } from "../../shared/canonical-origin";
import { assertLinkLifetime } from "../../shared/link-lifetime";
import { prisma } from "../../shared/prisma";
import { chunked, liveFolderCounts, notDeleted } from "../../shared/trash";
import { EmailService } from "../email/service";
import type { DownloadShare } from "../file/download-access";
import { FolderService } from "../folder/service";
import { isFolderIncludedInShare } from "../folder/share-access";
import { GroupRefusal, mayReadShare, type Caller } from "../group/access";
import { GroupService } from "../group/service";
import { isBlockedByScan, scanFieldsOf } from "../scan/status";
import { UserService } from "../user/service";
import { downloadsPerShare } from "./downloads";
import { CreateShareInput, ShareResponseSchema, UpdateShareInput } from "./dto";
import { NO_MAIL_SENT, pickRecipients } from "./recipients";
import { IShareRepository, PrismaShareRepository } from "./repository";

/** The fields a shared folder is shown with, the same as the share's own folders. */
const SHOWN_FOLDER = {
  id: true,
  name: true,
  description: true,
  objectName: true,
  parentId: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
  _count: liveFolderCounts,
} as const;

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  return [...new Map(items.map((item) => [item.id, item] as const)).values()];
}

/** A file that is being checked or is blocked by the virus scan is not put in a share. */
function assertShareable(files: Array<{ scanStatus?: string | null }>) {
  if (files.some(isBlockedByScan)) throw new Error("A file that is being checked or is blocked cannot be shared.");
}

/** Whether the browser that asks opened this share a short while ago; see hasOpenedShare. */
type OpenedBefore = (share: DownloadShare) => Promise<boolean>;

export class ShareService {
  constructor(private readonly shareRepository: IShareRepository = new PrismaShareRepository()) {}

  private emailService = new EmailService();
  private userService = new UserService();
  private folderService = new FolderService();
  private groupService = new GroupService();

  private async formatShareResponse(share: any) {
    return {
      ...share,
      // Where a share came from is for its maker's own list (listUserShares), never for a visitor.
      source: undefined,
      createdAt: share.createdAt.toISOString(),
      updatedAt: share.updatedAt.toISOString(),
      expiration: share.expiration?.toISOString() || null,
      alias: share.alias
        ? {
            ...share.alias,
            createdAt: share.alias.createdAt.toISOString(),
            updatedAt: share.alias.updatedAt.toISOString(),
          }
        : null,
      security: {
        maxViews: share.security.maxViews,
        hasPassword: !!share.security.password,
      },
      files:
        share.files?.map((file: any) => ({
          ...file,
          ...scanFieldsOf(file),
          size: file.size.toString(),
          createdAt: file.createdAt.toISOString(),
          updatedAt: file.updatedAt.toISOString(),
        })) || [],
      folders:
        share.folders && share.folders.length > 0
          ? await Promise.all(
              share.folders.map(async (folder: any) => {
                const totalSize = await this.folderService.calculateFolderSize(folder.id, folder.userId);
                return {
                  ...folder,
                  totalSize: totalSize.toString(),
                  createdAt: folder.createdAt.toISOString(),
                  updatedAt: folder.updatedAt.toISOString(),
                };
              })
            )
          : [],
      recipients:
        share.recipients?.map((recipient: any) => ({
          ...recipient,
          createdAt: recipient.createdAt.toISOString(),
          updatedAt: recipient.updatedAt.toISOString(),
        })) || [],
    };
  }

  /** `source`: "capio" when the request presented itself as Capio; the client cannot set it. */
  async createShare(data: CreateShareInput, userId: string, viaApiKey = false, source: string | null = null) {
    const { password, maxViews, files, folders, groupId, ...shareData } = data;

    await assertLinkLifetime(shareData.expiration ? new Date(shareData.expiration) : null);
    if (groupId) await this.groupService.assertMayPick(userId, groupId, viaApiKey);

    if (files && files.length > 0) {
      const existingFiles = await prisma.file.findMany({
        where: {
          id: { in: files },
          userId: userId,
          ...notDeleted,
        },
      });
      const notFoundFiles = files.filter((id) => !existingFiles.some((file) => file.id === id));
      if (notFoundFiles.length > 0) {
        throw new Error(`Files not found or access denied: ${notFoundFiles.join(", ")}`);
      }
      assertShareable(existingFiles);
    }

    if (folders && folders.length > 0) {
      const existingFolders = await prisma.folder.findMany({
        where: {
          id: { in: folders },
          userId: userId,
          ...notDeleted,
        },
      });
      const notFoundFolders = folders.filter((id) => !existingFolders.some((folder) => folder.id === id));
      if (notFoundFolders.length > 0) {
        throw new Error(`Folders not found or access denied: ${notFoundFolders.join(", ")}`);
      }
    }

    if ((!files || files.length === 0) && (!folders || folders.length === 0)) {
      throw new Error("At least one file or folder must be selected to create a share");
    }

    const security = await prisma.shareSecurity.create({
      data: {
        password: password ? await bcrypt.hash(password, 10) : null,
        maxViews: maxViews,
      },
    });

    const share = await this.shareRepository.createShare({
      ...shareData,
      groupId: groupId || null,
      files,
      folders,
      securityId: security.id,
      creatorId: userId,
      source,
    });

    const shareWithRelations = await this.shareRepository.findShareById(share.id);
    return ShareResponseSchema.parse(await this.formatShareResponse(shareWithRelations));
  }

  /** A share opened by its id: the maker is let in without the password, the others are judged by the group rule first. */
  async getShare(
    shareId: string,
    password?: string,
    caller: Caller | null = null,
    hasOpened: OpenedBefore = async () => false
  ) {
    return this.openShare(shareId, password, caller?.userId, caller, hasOpened);
  }

  private async openShare(
    shareId: string,
    password: string | undefined,
    userId: string | undefined,
    caller: Caller | null,
    hasOpened: OpenedBefore
  ) {
    const share = await this.shareRepository.findShareById(shareId);

    if (!share) {
      throw new Error("Share not found");
    }

    const verdict = mayReadShare(share, caller);
    if (!verdict.allowed) throw new GroupRefusal(verdict);

    if (userId && share.creatorId === userId) {
      return ShareResponseSchema.parse(await this.formatShareResponse(share));
    }

    if (share.expiration && new Date() > new Date(share.expiration)) {
      throw new Error("Share has expired");
    }

    // A reload or a second tab is the same view, and stays welcome when that view was the last one.
    const isSameView = share.security?.maxViews != null && (await hasOpened(share));

    if (!isSameView && share.security?.maxViews != null && share.views >= share.security.maxViews) {
      throw new Error("Share has reached maximum views");
    }

    if (share.security?.password && !password) {
      throw new Error("Password required");
    }

    if (share.security?.password && password) {
      const isPasswordValid = await bcrypt.compare(password, share.security.password);
      if (!isPasswordValid) {
        throw new Error("Invalid password");
      }
    }

    if (!isSameView) {
      const admitted = await prisma.share.updateMany({
        where: { id: shareId, ...(share.security?.maxViews != null ? { views: { lt: share.security.maxViews } } : {}) },
        data: { views: { increment: 1 } },
      });
      if (admitted.count !== 1) throw new Error("Share has reached maximum views");
    }

    const updatedShare = await this.shareRepository.findShareById(shareId);
    return ShareResponseSchema.parse(await this.formatShareResponse(await this.withFolderContents(updatedShare!)));
  }

  /**
   * A visitor sees what a shared folder holds now, sub folders included, not only what it held
   * when the share was made. Every file and folder is listed once.
   */
  private async withFolderContents<T extends { creatorId: string | null; files: any[]; folders: any[] }>(
    share: T
  ): Promise<T> {
    const ownerId = share.creatorId;
    if (!ownerId || share.folders.length === 0) return share;

    const ownerFolders = await prisma.folder.findMany({
      where: { userId: ownerId, ...notDeleted },
      select: SHOWN_FOLDER,
    });
    const parents = new Map(ownerFolders.map((folder) => [folder.id, folder.parentId]));
    const sharedRootIds = new Set(share.folders.map((folder) => folder.id));
    const inside = ownerFolders.filter((folder) => isFolderIncludedInShare(folder.id, sharedRootIds, parents));

    const files = [];
    for (const folderIds of chunked(inside.map((folder) => folder.id))) {
      files.push(
        ...(await prisma.file.findMany({ where: { userId: ownerId, folderId: { in: folderIds }, ...notDeleted } }))
      );
    }

    return {
      ...share,
      files: uniqueById([...share.files, ...files]),
      folders: uniqueById([...share.folders, ...inside]),
    };
  }

  async updateShare(shareId: string, data: Omit<UpdateShareInput, "id">, userId: string, viaApiKey = false) {
    const { password, maxViews, recipients, groupId, ...shareData } = data;

    const share = await this.shareRepository.findShareById(shareId);
    if (!share) {
      throw new Error("Share not found");
    }

    if (share.creatorId !== userId) {
      throw new Error("Unauthorized to update this share");
    }

    // Only a changed group is judged: a maker who left the group keeps the share they already limited to it.
    if (groupId && groupId !== share.groupId) await this.groupService.assertMayPick(userId, groupId, viaApiKey);

    // Missing leaves the end date alone, null clears it. Judged before anything is written, so a
    // refused update changes nothing.
    const expiration = typeof shareData.expiration === "string" ? new Date(shareData.expiration) : shareData.expiration;
    if (expiration !== undefined) await assertLinkLifetime(expiration, share.expiration);

    if (password || maxViews !== undefined) {
      await this.shareRepository.updateShareSecurity(share.securityId, {
        password: password ? await bcrypt.hash(password, 10) : undefined,
        maxViews: maxViews,
      });
    }

    if (recipients) {
      await this.shareRepository.removeRecipients(
        shareId,
        share.recipients.map((r) => r.email)
      );
      if (recipients.length > 0) {
        await this.shareRepository.addRecipients(shareId, recipients);
      }
    }

    await this.shareRepository.updateShare(shareId, {
      ...shareData,
      expiration,
      ...(groupId !== undefined ? { groupId } : {}),
    });
    const shareWithRelations = await this.shareRepository.findShareById(shareId);

    return await this.formatShareResponse(shareWithRelations);
  }

  async deleteShare(id: string) {
    const share = await this.shareRepository.findShareById(id);
    if (!share) {
      throw new Error("Share not found");
    }

    // One batch rather than a transaction that is held open between queries: a large selection
    // deleted at once would otherwise wait too long for its turn. The links to files and folders
    // go with the share, the database removes them.
    const [deleted] = await prisma.$transaction([
      prisma.share.delete({ where: { id }, include: { security: true } }),
      prisma.shareSecurity.delete({ where: { id: share.securityId } }),
    ]);

    return ShareResponseSchema.parse(await this.formatShareResponse(deleted));
  }

  async listUserShares(userId: string) {
    const [shares, downloads] = await Promise.all([
      this.shareRepository.findSharesByUserId(userId),
      downloadsPerShare(userId),
    ]);
    return await Promise.all(
      shares.map(async (share) => ({
        ...(await this.formatShareResponse(share)),
        downloads: downloads.get(share.id) ?? 0,
        source: share.source ?? null,
      }))
    );
  }

  async updateSharePassword(shareId: string, userId: string, password: string | null) {
    const share = await this.shareRepository.findShareById(shareId);
    if (!share) {
      throw new Error("Share not found");
    }

    if (share.creatorId !== userId) {
      throw new Error("Unauthorized to update this share");
    }

    await this.shareRepository.updateShareSecurity(share.security.id, {
      password: password ? await bcrypt.hash(password, 10) : null,
    });

    const updated = await this.shareRepository.findShareById(shareId);
    return ShareResponseSchema.parse(await this.formatShareResponse(updated));
  }

  async addItemsToShare(shareId: string, userId: string, fileIds: string[], folderIds: string[]) {
    const share = await this.shareRepository.findShareById(shareId);
    if (!share) {
      throw new Error("Share not found");
    }

    if (share.creatorId !== userId) {
      throw new Error("Unauthorized to update this share");
    }

    // Only the caller's own, judged before anything is connected. Somebody else's id answers like an id that does not exist.
    const existingFiles = fileIds.length > 0 ? await this.shareRepository.findFilesByIds(fileIds, userId) : [];
    const notFoundFiles = fileIds.filter((id) => !existingFiles.some((file) => file.id === id));
    if (notFoundFiles.length > 0) {
      throw new Error(`Files not found: ${notFoundFiles.join(", ")}`);
    }
    assertShareable(existingFiles);

    const existingFolders = folderIds.length > 0 ? await this.shareRepository.findFoldersByIds(folderIds, userId) : [];
    const notFoundFolders = folderIds.filter((id) => !existingFolders.some((folder) => folder.id === id));
    if (notFoundFolders.length > 0) {
      throw new Error(`Folders not found: ${notFoundFolders.join(", ")}`);
    }

    if (fileIds.length > 0) await this.shareRepository.addFilesToShare(shareId, fileIds);
    if (folderIds.length > 0) await this.shareRepository.addFoldersToShare(shareId, folderIds);

    const updated = await this.shareRepository.findShareById(shareId);
    return ShareResponseSchema.parse(await this.formatShareResponse(updated));
  }

  async removeItemsFromShare(shareId: string, userId: string, fileIds: string[], folderIds: string[]) {
    const share = await this.shareRepository.findShareById(shareId);
    if (!share) {
      throw new Error("Share not found");
    }

    if (share.creatorId !== userId) {
      throw new Error("Unauthorized to update this share");
    }

    if (fileIds.length > 0) {
      await this.shareRepository.removeFilesFromShare(shareId, fileIds);
    }

    if (folderIds.length > 0) {
      await this.shareRepository.removeFoldersFromShare(shareId, folderIds);
    }

    const updated = await this.shareRepository.findShareById(shareId);
    return ShareResponseSchema.parse(await this.formatShareResponse(updated));
  }

  async findShareById(id: string) {
    const share = await this.shareRepository.findShareById(id);
    if (!share) {
      throw new Error("Share not found");
    }
    return share;
  }

  async addRecipients(shareId: string, userId: string, emails: string[]) {
    const share = await this.shareRepository.findShareById(shareId);
    if (!share) {
      throw new Error("Share not found");
    }

    if (share.creatorId !== userId) {
      throw new Error("Unauthorized to update this share");
    }

    await this.shareRepository.addRecipients(shareId, emails);
    const updated = await this.shareRepository.findShareById(shareId);
    return ShareResponseSchema.parse(await this.formatShareResponse(updated));
  }

  async removeRecipients(shareId: string, userId: string, emails: string[]) {
    const share = await this.shareRepository.findShareById(shareId);
    if (!share) {
      throw new Error("Share not found");
    }

    if (share.creatorId !== userId) {
      throw new Error("Unauthorized to update this share");
    }

    await this.shareRepository.removeRecipients(shareId, emails);
    const updated = await this.shareRepository.findShareById(shareId);
    return ShareResponseSchema.parse(await this.formatShareResponse(updated));
  }

  async createOrUpdateAlias(shareId: string, alias: string, userId: string) {
    const share = await this.findShareById(shareId);

    if (!share) {
      throw new Error("Share not found");
    }

    if (share.creatorId !== userId) {
      throw new Error("Unauthorized to update this share");
    }

    const existingAlias = await prisma.shareAlias.findUnique({
      where: { alias },
    });

    if (existingAlias && existingAlias.shareId !== shareId) {
      throw new Error("Alias already in use");
    }

    const shareAlias = await prisma.shareAlias.upsert({
      where: { shareId },
      create: { shareId, alias },
      update: { alias },
    });

    return {
      ...shareAlias,
      createdAt: shareAlias.createdAt.toISOString(),
      updatedAt: shareAlias.updatedAt.toISOString(),
    };
  }

  async getShareByAlias(
    alias: string,
    password?: string,
    caller: Caller | null = null,
    hasOpened: OpenedBefore = async () => false
  ) {
    const shareAlias = await prisma.shareAlias.findUnique({
      where: { alias },
      include: {
        share: {
          include: {
            security: true,
            files: { where: notDeleted },
            recipients: true,
          },
        },
      },
    });

    if (!shareAlias) {
      throw new Error("Share not found");
    }

    // The maker gets no bypass here: opening by the link counts as a visit, as it always did.
    return this.openShare(shareAlias.shareId, password, undefined, caller, hasOpened);
  }

  /** Mails the link to the picked recipients, or to all of them when none are named. */
  async notifyRecipients(shareId: string, userId: string, picked?: string[]) {
    const share = await this.shareRepository.findShareById(shareId);

    if (!share) {
      throw new Error("Share not found");
    }

    if (share.creatorId !== userId) {
      throw new Error("Unauthorized to access this share");
    }

    const { mail, unknown } = pickRecipients(share.recipients, picked);
    if (mail.length === 0) {
      throw new Error("No recipients found for this share");
    }

    if (!share.alias) {
      throw new Error("This share has no link yet");
    }
    // Built here from the share itself: a link from the request would let a maker point the button anywhere.
    const shareLink = `${getCanonicalOrigin()}/s/${share.alias.alias}`;

    let senderName = "Someone";
    try {
      const sender = await this.userService.getUserById(userId);
      if (sender.firstName && sender.lastName) {
        senderName = `${sender.firstName} ${sender.lastName}`;
      } else if (sender.firstName) {
        senderName = sender.firstName;
      } else if (sender.username) {
        senderName = sender.username;
      }
    } catch (error) {
      console.error(`Failed to get sender information for user ${userId}:`, error);
    }

    const facts = await this.shareFacts(share).catch((error) => {
      console.error(`Could not count the files of share ${shareId}:`, error);
      return undefined;
    });

    const notifiedRecipients: string[] = [];
    const failedRecipients = [...unknown];

    for (const email of mail) {
      try {
        await this.emailService.sendShareNotification(email, shareLink, share.name || undefined, senderName, facts);
        notifiedRecipients.push(email);
      } catch (error: any) {
        // Switched off is the same for everybody: say so instead of "failed".
        if (error?.message === "SMTP is not enabled") throw error;
        console.error(`Failed to send email to ${email}:`, error);
        failedRecipients.push(email);
      }
    }

    if (notifiedRecipients.length === 0) throw new Error(NO_MAIL_SENT);

    return {
      message: `Successfully sent notifications to ${notifiedRecipients.length} recipients`,
      notifiedRecipients,
      failedRecipients,
    };
  }

  /** Files in the share, its folders included, each counted once; for the mail to the recipients. */
  private async shareFacts(share: {
    files: Array<{ id: string; size: bigint }>;
    folders: Array<{ id: string; userId: string }>;
    expiration: Date | null;
  }) {
    const files = new Map<string, bigint>(share.files.map((file) => [file.id, file.size]));
    for (const folder of share.folders) {
      for (const file of await this.folderService.getAllFilesInFolder(folder.id, folder.userId)) {
        files.set(file.id, file.size);
      }
    }
    const bytes = [...files.values()].reduce((sum, size) => sum + size, BigInt(0));
    return { files: files.size, bytes: Number(bytes), expiration: share.expiration };
  }

  async getShareMetadataByAlias(alias: string) {
    const share = await this.shareRepository.findShareByAlias(alias);
    if (!share) {
      throw new Error("Share not found");
    }

    // Link previews are read by anybody, signed in or not: a group share shows nothing of itself, not even its state.
    if (share.groupId) {
      return {
        name: null,
        description: null,
        totalFiles: 0,
        totalFolders: 0,
        hasPassword: false,
        isExpired: false,
        isMaxViewsReached: false,
        groupOnly: true,
      };
    }

    const isExpired = share.expiration ? new Date(share.expiration) < new Date() : false;
    const isMaxViewsReached = share.security.maxViews !== null ? share.views >= share.security.maxViews : false;
    const hasPassword = !!share.security.password;

    return {
      groupOnly: false,
      // The name is the title of the preview; the rest waits for the password.
      name: share.name,
      description: hasPassword ? null : share.description,
      totalFiles: hasPassword ? 0 : (share.files?.length ?? 0),
      totalFolders: hasPassword ? 0 : (share.folders?.length ?? 0),
      hasPassword,
      isExpired,
      isMaxViewsReached,
    };
  }
}
