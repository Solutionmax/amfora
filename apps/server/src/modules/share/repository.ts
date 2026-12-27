import type { Share, ShareSecurity } from "@prisma/client";

import { prisma } from "../../shared/prisma";
import { liveFolderCounts, notDeleted } from "../../shared/trash";
import type { CreateShareInput } from "./dto";
import { recipientKey, uniqueRecipients } from "./recipients";

export interface IShareRepository {
  createShare(
    data: CreateShareInput & { securityId: string; creatorId: string; source?: string | null }
  ): Promise<Share>;
  findShareById(id: string): Promise<
    | (Share & {
        security: ShareSecurity;
        files: any[];
        folders: any[];
        recipients: { email: string }[];
        alias: { alias: string } | null;
        group: { id: string; name: string } | null;
      })
    | null
  >;
  findShareBySecurityId(
    securityId: string
  ): Promise<(Share & { security: ShareSecurity; files: any[]; folders: any[] }) | null>;
  findShareByAlias(
    alias: string
  ): Promise<(Share & { security: ShareSecurity; files: any[]; folders: any[]; recipients: any[] }) | null>;
  updateShare(id: string, data: Partial<Share>): Promise<Share>;
  updateShareSecurity(id: string, data: Partial<ShareSecurity>): Promise<ShareSecurity>;
  deleteShare(id: string): Promise<Share>;
  incrementViews(id: string): Promise<Share>;
  addFilesToShare(shareId: string, fileIds: string[]): Promise<void>;
  removeFilesFromShare(shareId: string, fileIds: string[]): Promise<void>;
  addFoldersToShare(shareId: string, folderIds: string[]): Promise<void>;
  removeFoldersFromShare(shareId: string, folderIds: string[]): Promise<void>;
  findFilesByIds(fileIds: string[], userId: string): Promise<any[]>;
  findFoldersByIds(folderIds: string[], userId: string): Promise<any[]>;
  addRecipients(shareId: string, emails: string[]): Promise<void>;
  removeRecipients(shareId: string, emails: string[]): Promise<void>;
  findSharesByUserId(
    userId: string
  ): Promise<(Share & { security: ShareSecurity; files: any[]; folders: any[]; recipients: any[]; alias: any })[]>;
}

export class PrismaShareRepository implements IShareRepository {
  async createShare(
    data: Omit<CreateShareInput, "password" | "maxViews"> & {
      securityId: string;
      creatorId: string;
      source?: string | null;
    }
  ): Promise<Share> {
    const { files, folders, recipients, expiration, ...shareData } = data;

    const validFiles = (files ?? []).filter((id) => id && id.trim().length > 0);
    const validFolders = (folders ?? []).filter((id) => id && id.trim().length > 0);
    const validRecipients = (recipients ?? []).filter((email) => email && email.trim().length > 0);

    return prisma.share.create({
      data: {
        ...shareData,
        expiration: expiration ? new Date(expiration) : null,
        files:
          validFiles.length > 0
            ? {
                connect: validFiles.map((id) => ({ id })),
              }
            : undefined,
        folders:
          validFolders.length > 0
            ? {
                connect: validFolders.map((id) => ({ id })),
              }
            : undefined,
        recipients:
          validRecipients?.length > 0
            ? {
                create: uniqueRecipients(validRecipients).map((email) => ({ email })),
              }
            : undefined,
      },
    });
  }

  async findShareById(id: string) {
    return prisma.share.findUnique({
      where: { id },
      include: {
        alias: true,
        group: { select: { id: true, name: true } },
        security: true,
        files: { where: notDeleted },
        folders: {
          where: notDeleted,
          select: {
            id: true,
            name: true,
            description: true,
            objectName: true,
            parentId: true,
            userId: true,
            createdAt: true,
            updatedAt: true,
            _count: liveFolderCounts,
          },
        },
        recipients: true,
      },
    });
  }

  async findShareBySecurityId(securityId: string) {
    return prisma.share.findUnique({
      where: { securityId },
      include: {
        security: true,
        files: { where: notDeleted },
        folders: {
          where: notDeleted,
          select: {
            id: true,
            name: true,
            description: true,
            objectName: true,
            parentId: true,
            userId: true,
            createdAt: true,
            updatedAt: true,
            _count: liveFolderCounts,
          },
        },
      },
    });
  }

  async findShareByAlias(alias: string) {
    const shareAlias = await prisma.shareAlias.findUnique({
      where: { alias },
      include: {
        share: {
          include: {
            group: { select: { id: true, name: true } },
            security: true,
            files: { where: notDeleted },
            folders: {
              where: notDeleted,
              select: {
                id: true,
                name: true,
                description: true,
                objectName: true,
                parentId: true,
                userId: true,
                createdAt: true,
                updatedAt: true,
                _count: liveFolderCounts,
              },
            },
            recipients: true,
          },
        },
      },
    });

    return shareAlias?.share || null;
  }

  async updateShare(id: string, data: Partial<Share>): Promise<Share> {
    return prisma.share.update({
      where: { id },
      data,
    });
  }

  async updateShareSecurity(id: string, data: Partial<ShareSecurity>): Promise<ShareSecurity> {
    return prisma.shareSecurity.update({
      where: { id },
      data,
    });
  }

  async deleteShare(id: string): Promise<Share> {
    return prisma.share.delete({
      where: { id },
    });
  }

  async incrementViews(id: string): Promise<Share> {
    return prisma.share.update({
      where: { id },
      data: {
        views: {
          increment: 1,
        },
      },
    });
  }

  async addFilesToShare(shareId: string, fileIds: string[]): Promise<void> {
    await prisma.share.update({
      where: { id: shareId },
      data: {
        files: {
          connect: fileIds.map((id) => ({ id })),
        },
      },
    });
  }

  async addFoldersToShare(shareId: string, folderIds: string[]): Promise<void> {
    await prisma.share.update({
      where: { id: shareId },
      data: {
        folders: {
          connect: folderIds.map((id) => ({ id })),
        },
      },
    });
  }

  async removeFilesFromShare(shareId: string, fileIds: string[]): Promise<void> {
    await prisma.share.update({
      where: { id: shareId },
      data: {
        files: {
          disconnect: fileIds.map((id) => ({ id })),
        },
      },
    });
  }

  async removeFoldersFromShare(shareId: string, folderIds: string[]): Promise<void> {
    await prisma.share.update({
      where: { id: shareId },
      data: {
        folders: {
          disconnect: folderIds.map((id) => ({ id })),
        },
      },
    });
  }

  async findFilesByIds(fileIds: string[], userId: string): Promise<any[]> {
    return prisma.file.findMany({
      where: {
        id: {
          in: fileIds,
        },
        userId,
        ...notDeleted,
      },
    });
  }

  async findFoldersByIds(folderIds: string[], userId: string): Promise<any[]> {
    return prisma.folder.findMany({
      where: {
        id: {
          in: folderIds,
        },
        userId,
        ...notDeleted,
      },
    });
  }

  /** Adds only addresses the share does not have yet: twice on the list would be two mails. */
  async addRecipients(shareId: string, emails: string[]): Promise<void> {
    const known = new Set((await this.recipientsOf(shareId)).map((row) => recipientKey(row.email)));
    const fresh = uniqueRecipients(emails).filter((email) => !known.has(email));
    if (fresh.length === 0) return;
    await prisma.shareRecipient.createMany({ data: fresh.map((email) => ({ shareId, email })) });
  }

  /** Older versions stored an address as it was typed, so capitals are left out of the comparison. */
  async removeRecipients(shareId: string, emails: string[]): Promise<void> {
    const gone = new Set(emails.map(recipientKey));
    const ids = (await this.recipientsOf(shareId)).filter((row) => gone.has(recipientKey(row.email))).map((r) => r.id);
    await prisma.shareRecipient.deleteMany({ where: { id: { in: ids } } });
  }

  private recipientsOf(shareId: string) {
    return prisma.shareRecipient.findMany({ where: { shareId }, select: { id: true, email: true } });
  }

  async findSharesByUserId(userId: string) {
    return prisma.share.findMany({
      where: {
        creatorId: userId,
      },
      include: {
        group: { select: { id: true, name: true } },
        security: true,
        files: { where: notDeleted },
        folders: {
          where: notDeleted,
          select: {
            id: true,
            name: true,
            description: true,
            objectName: true,
            parentId: true,
            userId: true,
            createdAt: true,
            updatedAt: true,
            _count: liveFolderCounts,
          },
        },
        recipients: true,
        alias: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }
}
