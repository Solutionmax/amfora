import { randomUUID } from "node:crypto";

import { env } from "../../env";
import { assertName } from "../../shared/item-name";
import { assertLinkLifetime } from "../../shared/link-lifetime";
import { prisma } from "../../shared/prisma";
import { RefusedError } from "../../shared/refused";
import { generateUniqueFileName, parseFileName } from "../../utils/file-name-generator";
import { recordActivity } from "../activity/activity";
import { noteStorageUsage } from "../activity/notifications";
import { afterFilesReceived } from "../activity/notify";
import { EmailService } from "../email/service";
import { FileService } from "../file/service";
import { storedSizeOf } from "../file/stored-size";
import { kickScanQueue } from "../scan/queue";
import { FileBlockedError, initialScanFields, isBlockedByScan, scanFieldsOf } from "../scan/status";
import { checkOwnerQuota, reserveUpload } from "../storage/accounting";
import {
  abandonCopy,
  commitCopy,
  prepareCopy,
  queueDeletion,
  queueReceiveDeletion,
  sweepStorageCleanup,
} from "../storage/cleanup";
import { partLength } from "../storage/part-size";
import { UserService } from "../user/service";
import {
  CreateReverseShareInput,
  ReverseShareResponseSchema,
  UpdateReverseShareInput,
  UploadToReverseShareInput,
} from "./dto";
import { ReverseShareRepository } from "./repository";
import { assertUploadedFile, assertUploadGrant, isGrantedName, uploadIdOf } from "./upload-policy";

interface ReverseShareData {
  id: string;
  name: string | null;
  description: string | null;
  expiration: Date | null;
  maxFiles: number | null;
  maxFileSize: bigint | null;
  allowedFileTypes: string | null;
  password: string | null;
  pageLayout: string;
  isActive: boolean;
  nameFieldRequired: string;
  emailFieldRequired: string;
  createdAt: Date;
  updatedAt: Date;
  creatorId: string;
  files: any[];
  alias?: {
    id: string;
    alias: string;
    reverseShareId: string;
    createdAt: Date;
    updatedAt: Date;
  } | null;
}

export class ReverseShareService {
  private reverseShareRepository = new ReverseShareRepository();
  private fileService = new FileService();
  private emailService = new EmailService();
  private userService = new UserService();

  private uploadSessions = new Map<
    string,
    {
      reverseShareId: string;
      uploaderName: string;
      uploaderEmail?: string;
      files: string[];
      bytes: number;
      place: string | null;
      timeout: NodeJS.Timeout;
    }
  >();

  async createReverseShare(data: CreateReverseShareInput, creatorId: string) {
    await assertLinkLifetime(data.expiration ? new Date(data.expiration) : null);
    const reverseShare = await this.reverseShareRepository.create(data, creatorId);
    return ReverseShareResponseSchema.parse(this.formatReverseShareResponse(reverseShare));
  }

  async listUserReverseShares(creatorId: string) {
    const reverseShares = await this.reverseShareRepository.findByCreatorId(creatorId);

    const formatted = reverseShares.map((reverseShare: ReverseShareData) =>
      ReverseShareResponseSchema.parse(this.formatReverseShareResponse(reverseShare))
    );

    return formatted;
  }

  async getReverseShareById(id: string, creatorId?: string) {
    const reverseShare = await this.reverseShareRepository.findById(id);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (creatorId && reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to access this reverse share");
    }

    return ReverseShareResponseSchema.parse(this.formatReverseShareResponse(reverseShare));
  }

  async getReverseShareForUpload(id: string, password?: string) {
    const reverseShare = await this.reverseShareRepository.findById(id);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (!reverseShare.isActive) {
      throw new Error("Reverse share is inactive");
    }

    if (reverseShare.expiration && new Date(reverseShare.expiration) < new Date()) {
      throw new Error("Reverse share has expired");
    }

    if (reverseShare.password) {
      if (!password) {
        throw new Error("Password required");
      }
      const isValidPassword = await this.reverseShareRepository.comparePassword(password, reverseShare.password);
      if (!isValidPassword) {
        throw new Error("Invalid password");
      }
    }

    const currentFileCount = await this.reverseShareRepository.countFilesByReverseShareId(id);

    return {
      id: reverseShare.id,
      name: reverseShare.name,
      description: reverseShare.description,
      maxFiles: reverseShare.maxFiles,
      maxFileSize: reverseShare.maxFileSize ? Number(reverseShare.maxFileSize) : null,
      allowedFileTypes: reverseShare.allowedFileTypes,
      pageLayout: reverseShare.pageLayout,
      hasPassword: !!reverseShare.password,
      currentFileCount,
      nameFieldRequired: reverseShare.nameFieldRequired,
      emailFieldRequired: reverseShare.emailFieldRequired,
    };
  }

  async getReverseShareForUploadByAlias(alias: string, password?: string) {
    const reverseShare = await this.reverseShareRepository.findByAlias(alias);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (!reverseShare.isActive) {
      throw new Error("Reverse share is inactive");
    }

    if (reverseShare.expiration && new Date(reverseShare.expiration) < new Date()) {
      throw new Error("Reverse share has expired");
    }

    if (reverseShare.password) {
      if (!password) {
        throw new Error("Password required");
      }
      const isValidPassword = await this.reverseShareRepository.comparePassword(password, reverseShare.password);
      if (!isValidPassword) {
        throw new Error("Invalid password");
      }
    }

    const currentFileCount = await this.reverseShareRepository.countFilesByReverseShareId(reverseShare.id);

    return {
      id: reverseShare.id,
      name: reverseShare.name,
      description: reverseShare.description,
      maxFiles: reverseShare.maxFiles,
      maxFileSize: reverseShare.maxFileSize ? Number(reverseShare.maxFileSize) : null,
      allowedFileTypes: reverseShare.allowedFileTypes,
      pageLayout: reverseShare.pageLayout,
      hasPassword: !!reverseShare.password,
      currentFileCount,
      nameFieldRequired: reverseShare.nameFieldRequired,
      emailFieldRequired: reverseShare.emailFieldRequired,
    };
  }

  async updateReverseShare(id: string, data: Partial<UpdateReverseShareInput>, creatorId: string) {
    const reverseShare = await this.reverseShareRepository.findById(id);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to update this reverse share");
    }

    if (data.expiration !== undefined) {
      await assertLinkLifetime(data.expiration === null ? null : new Date(data.expiration), reverseShare.expiration);
    }

    const updatedReverseShare = await this.reverseShareRepository.update(id, data);
    return ReverseShareResponseSchema.parse(this.formatReverseShareResponse(updatedReverseShare));
  }

  async deleteReverseShare(id: string, creatorId: string) {
    const reverseShare = await this.reverseShareRepository.findById(id);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to delete this reverse share");
    }

    const deletedReverseShare = await prisma.$transaction(async (tx) => {
      await queueReceiveDeletion(tx, id);
      return tx.reverseShare.delete({ where: { id }, include: { files: true, alias: true } });
    });
    await sweepStorageCleanup(new Date());
    return ReverseShareResponseSchema.parse(this.formatReverseShareResponse(deletedReverseShare));
  }

  async getPresignedUrl(
    id: string,
    metadata: { filename: string; extension: string; size: number },
    password?: string
  ) {
    const reverseShare = await this.reverseShareRepository.findById(id);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (!reverseShare.isActive) {
      throw new Error("Reverse share is inactive");
    }

    if (reverseShare.expiration && new Date(reverseShare.expiration) < new Date()) {
      throw new Error("Reverse share has expired");
    }

    if (reverseShare.password) {
      if (!password) {
        throw new Error("Password required");
      }
      const isValidPassword = await this.reverseShareRepository.comparePassword(password, reverseShare.password);
      if (!isValidPassword) {
        throw new Error("Invalid password");
      }
    }

    return this.issueUpload(reverseShare, metadata);
  }

  async getPresignedUrlByAlias(
    alias: string,
    metadata: { filename: string; extension: string; size: number },
    password?: string
  ) {
    const reverseShare = await this.reverseShareRepository.findByAlias(alias);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (!reverseShare.isActive) {
      throw new Error("Reverse share is inactive");
    }

    if (reverseShare.expiration && new Date(reverseShare.expiration) < new Date()) {
      throw new Error("Reverse share has expired");
    }

    if (reverseShare.password) {
      if (!password) {
        throw new Error("Password required");
      }
      const isValidPassword = await this.reverseShareRepository.comparePassword(password, reverseShare.password);
      if (!isValidPassword) {
        throw new Error("Invalid password");
      }
    }

    return this.issueUpload(reverseShare, metadata);
  }

  private async issueUpload(
    reverseShare: ReverseShareData,
    metadata: { filename: string; extension: string; size: number }
  ) {
    await this.validateUploadMetadata(reverseShare, metadata);
    const objectName = `pending-reverse/${reverseShare.id}/${randomUUID()}`;
    const expires = 900;
    await reserveUpload(
      reverseShare.creatorId,
      objectName,
      BigInt(metadata.size),
      new Date(Date.now() + expires * 1000)
    );
    await prisma.reverseUpload.create({
      data: {
        objectName,
        filename: metadata.filename,
        size: BigInt(metadata.size),
        reverseShareId: reverseShare.id,
        expiresAt: new Date(Date.now() + expires * 1000),
      },
    });
    let url;
    try {
      url = await this.fileService.getPresignedPutUrl(objectName, expires, metadata.size);
    } catch (error) {
      await prisma.$transaction(async (tx) => {
        await tx.reverseUpload.deleteMany({ where: { objectName } });
        await tx.uploadReservation.deleteMany({ where: { objectName } });
      });
      throw error;
    }
    return { url, expiresIn: expires, objectName };
  }

  private async validateUploadMetadata(
    share: ReverseShareData,
    metadata: { filename: string; extension: string; size: number }
  ) {
    const { filename, extension } = metadata;
    // A file without an extension comes as README.README, see isGrantedName.
    assertName(filename === `${extension}.${extension}` ? extension : filename);
    assertUploadedFile(
      { ...share, nameFieldRequired: "OPTIONAL", emailFieldRequired: "OPTIONAL" },
      { name: metadata.filename, extension: metadata.extension, size: metadata.size },
      metadata.size
    );
    if (
      share.maxFiles &&
      (await prisma.reverseShareFile.count({ where: { reverseShareId: share.id } })) >= share.maxFiles
    )
      throw new RefusedError("Maximum number of files reached");
  }

  async registerFileUpload(
    reverseShareId: string,
    fileData: UploadToReverseShareInput,
    password?: string,
    place: string | null = null
  ) {
    const reverseShare = await this.reverseShareRepository.findById(reverseShareId);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (!reverseShare.isActive) {
      throw new Error("Reverse share is inactive");
    }

    if (reverseShare.expiration && new Date(reverseShare.expiration) < new Date()) {
      throw new Error("Reverse share has expired");
    }

    if (reverseShare.password) {
      if (!password) {
        throw new Error("Password required");
      }
      const isValidPassword = await this.reverseShareRepository.comparePassword(password, reverseShare.password);
      if (!isValidPassword) {
        throw new Error("Invalid password");
      }
    }

    return this.finishUpload(reverseShare, fileData, place);
  }

  async registerFileUploadByAlias(
    alias: string,
    fileData: UploadToReverseShareInput,
    password?: string,
    place: string | null = null
  ) {
    const reverseShare = await this.reverseShareRepository.findByAlias(alias);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (!reverseShare.isActive) {
      throw new Error("Reverse share is inactive");
    }

    if (reverseShare.expiration && new Date(reverseShare.expiration) < new Date()) {
      throw new Error("Reverse share has expired");
    }

    if (reverseShare.password) {
      if (!password) {
        throw new Error("Password required");
      }
      const isValidPassword = await this.reverseShareRepository.comparePassword(password, reverseShare.password);
      if (!isValidPassword) {
        throw new Error("Invalid password");
      }
    }

    return this.finishUpload(reverseShare, fileData, place);
  }

  /** Registers an upload once: who asks again, because the answer got lost, gets the file that is there. */
  private async finishUpload(
    reverseShare: ReverseShareData,
    fileData: UploadToReverseShareInput,
    place: string | null
  ) {
    try {
      return await this.commitUpload(reverseShare, fileData, place);
    } catch (error) {
      const upload = uploadIdOf(fileData.objectName);
      const file =
        upload &&
        (await prisma.reverseShareFile.findFirst({
          where: {
            reverseShareId: reverseShare.id,
            objectName: { startsWith: `reverse-shares/${reverseShare.id}/${upload}-` },
          },
        }));
      if (!file) throw error;
      return this.formatFileResponse(file);
    }
  }

  private async commitUpload(
    reverseShare: ReverseShareData,
    fileData: UploadToReverseShareInput,
    place: string | null
  ) {
    const grant = await prisma.reverseUpload.findUnique({ where: { objectName: fileData.objectName } });
    assertUploadGrant(grant, reverseShare.id);
    if (!isGrantedName(grant!.filename, fileData.name) || grant!.size !== BigInt(fileData.size))
      throw new RefusedError("Upload metadata does not match authorization");
    const stored = await storedSizeOf(this.fileService, fileData.objectName);
    if (stored.state === "unavailable") throw new Error("Storage did not answer");
    if (stored.state === "missing") throw new RefusedError("The file was not found in storage. Upload it first.");
    assertUploadedFile(reverseShare, fileData, Number(stored.size));
    // A signed PUT can be replayed until expiry. Commit a private copy so replays never overwrite accepted files.
    // The upload it came from is in the name, so that a second request for it finds the file.
    const name = [uploadIdOf(fileData.objectName), randomUUID()].filter(Boolean).join("-");
    const finalKey = `reverse-shares/${reverseShare.id}/${name}`;
    await prisma.$transaction((tx) => prepareCopy(tx, finalKey));
    try {
      await this.fileService.copyObject(fileData.objectName, finalKey);
      const committedSize = await this.fileService.getObjectSize(finalKey);
      assertUploadedFile(reverseShare, fileData, committedSize);
      const file = await prisma.$transaction(async (tx) => {
        await checkOwnerQuota(tx, reverseShare.creatorId, BigInt(committedSize), fileData.objectName);
        await commitCopy(tx, finalKey);
        const consumed = await tx.reverseUpload.updateMany({
          where: {
            objectName: fileData.objectName,
            reverseShareId: reverseShare.id,
            consumed: false,
            expiresAt: { gt: new Date() },
          },
          data: { consumed: true },
        });
        if (consumed.count !== 1) throw new RefusedError("Upload already registered or expired");
        const current = await tx.reverseShare.findUnique({ where: { id: reverseShare.id } });
        if (
          !current ||
          !current.isActive ||
          (current.expiration && current.expiration <= new Date()) ||
          current.password !== reverseShare.password
        )
          throw new RefusedError("Reverse share access changed");
        assertUploadedFile(current, fileData, committedSize);
        if (
          current.maxFiles &&
          (await tx.reverseShareFile.count({ where: { reverseShareId: reverseShare.id } })) >= current.maxFiles
        )
          throw new RefusedError("Maximum number of files reached");
        await tx.uploadReservation.deleteMany({ where: { objectName: fileData.objectName } });
        await queueDeletion(tx, fileData.objectName, grant!.uploadId, grant!.expiresAt);
        return tx.reverseShareFile.create({
          data: {
            ...fileData,
            objectName: finalKey,
            size: BigInt(committedSize),
            reverseShareId: reverseShare.id,
            ...initialScanFields(BigInt(committedSize)),
          },
        });
      });
      await sweepStorageCleanup(new Date());
      if (file.scanStatus === "pending") kickScanQueue();
      this.addFileToUploadSession(reverseShare, fileData, place);
      return this.formatFileResponse(file);
    } catch (error) {
      await abandonCopy(finalKey);
      await sweepStorageCleanup(new Date());
      throw error;
    }
  }

  async getFileInfo(fileId: string, creatorId: string) {
    const file = await this.reverseShareRepository.findFileById(fileId);
    if (!file) {
      throw new Error("File not found");
    }

    if (file.reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to access this file");
    }

    return {
      id: file.id,
      name: file.name,
      size: file.size,
      objectName: file.objectName,
      extension: file.extension,
    };
  }

  async downloadReverseShareFile(
    fileId: string,
    creatorId: string,
    requestContext?: { protocol: string; host: string }
  ) {
    const file = await this.reverseShareRepository.findFileById(fileId);
    if (!file) {
      throw new Error("File not found");
    }

    if (file.reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to download this file");
    }
    if (isBlockedByScan(file)) throw new FileBlockedError(file);

    const fileName = file.name;
    const expires = parseInt(env.PRESIGNED_URL_EXPIRATION);

    // Import storage config to check if using internal or external S3
    const { isInternalStorage } = await import("../../config/storage.config.js");

    if (isInternalStorage) {
      // Internal storage: Use frontend proxy (much simpler!)
      const url = `/api/files/download?objectName=${encodeURIComponent(file.objectName)}`;
      return { url, expiresIn: expires };
    } else {
      // External S3: Use presigned URLs directly (more efficient, no backend proxy)
      const url = await this.fileService.getPresignedGetUrl(file.objectName, expires, fileName);
      return { url, expiresIn: expires };
    }
  }

  async deleteReverseShareFile(fileId: string, creatorId: string) {
    const file = await this.reverseShareRepository.findFileById(fileId);
    if (!file) {
      throw new Error("File not found");
    }

    if (file.reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to delete this file");
    }

    await this.fileService.deleteObject(file.objectName);

    const deletedFile = await this.reverseShareRepository.deleteFile(fileId);
    return this.formatFileResponse(deletedFile);
  }

  async checkPassword(id: string, password: string) {
    const reverseShare = await this.reverseShareRepository.findById(id);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (!reverseShare.password) {
      return { valid: true };
    }

    const isValid = await this.reverseShareRepository.comparePassword(password, reverseShare.password);
    return { valid: isValid };
  }

  async updatePassword(id: string, password: string | null, creatorId: string) {
    const reverseShare = await this.reverseShareRepository.findById(id);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to update this reverse share");
    }

    const updatedReverseShare = await this.reverseShareRepository.update(id, { password });
    return ReverseShareResponseSchema.parse(this.formatReverseShareResponse(updatedReverseShare));
  }

  async activateReverseShare(id: string, creatorId: string) {
    const reverseShare = await this.reverseShareRepository.findById(id);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to activate this reverse share");
    }

    const updatedReverseShare = await this.reverseShareRepository.update(id, { isActive: true });
    return ReverseShareResponseSchema.parse(this.formatReverseShareResponse(updatedReverseShare));
  }

  async deactivateReverseShare(id: string, creatorId: string) {
    const reverseShare = await this.reverseShareRepository.findById(id);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to deactivate this reverse share");
    }

    const updatedReverseShare = await this.reverseShareRepository.update(id, { isActive: false });
    return ReverseShareResponseSchema.parse(this.formatReverseShareResponse(updatedReverseShare));
  }

  async createOrUpdateAlias(reverseShareId: string, alias: string, userId: string) {
    const reverseShare = await this.reverseShareRepository.findById(reverseShareId);

    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (reverseShare.creatorId !== userId) {
      throw new Error("Unauthorized to update this reverse share");
    }

    const existingAlias = await prisma.reverseShareAlias.findUnique({
      where: { alias },
    });

    if (existingAlias && existingAlias.reverseShareId !== reverseShareId) {
      throw new Error("Alias already in use");
    }

    const reverseShareAlias = await prisma.reverseShareAlias.upsert({
      where: { reverseShareId },
      create: { reverseShareId, alias },
      update: { alias },
    });

    return {
      ...reverseShareAlias,
      createdAt: reverseShareAlias.createdAt.toISOString(),
      updatedAt: reverseShareAlias.updatedAt.toISOString(),
    };
  }

  async updateReverseShareFile(
    fileId: string,
    data: { name?: string; description?: string | null },
    creatorId: string
  ) {
    const file = await this.reverseShareRepository.findFileById(fileId);
    if (!file) {
      throw new Error("File not found");
    }

    if (file.reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to edit this file");
    }

    const updateData = { ...data };
    if (data.name && data.name !== file.name) {
      const { extension } = parseFileName(file.name);
      updateData.name = extension ? `${data.name.replace(/\.[^/.]+$/, "")}.${extension}` : data.name;
      assertName(updateData.name);
    }

    const updatedFile = await this.reverseShareRepository.updateFile(fileId, updateData);
    return this.formatFileResponse(updatedFile);
  }

  async copyReverseShareFileToUserFiles(fileId: string, creatorId: string) {
    const file = await this.reverseShareRepository.findFileById(fileId);
    if (!file) {
      throw new Error("File not found");
    }

    if (file.reverseShare.creatorId !== creatorId) {
      throw new Error("Unauthorized to copy this file");
    }

    const { prisma } = await import("../../shared/prisma.js");
    const { ConfigService } = await import("../config/service.js");
    const configService = new ConfigService();

    const maxFileSize = BigInt(await configService.getValue("maxFileSize"));
    if (file.size > maxFileSize) {
      const maxSizeMB = Number(maxFileSize) / (1024 * 1024);
      throw new Error(`File size exceeds the maximum allowed size of ${maxSizeMB}MB`);
    }

    if (isBlockedByScan(file)) throw new FileBlockedError(file);
    const newObjectName = `committed/${creatorId}/${randomUUID()}`;
    await reserveUpload(creatorId, newObjectName, file.size, new Date(Date.now() + 3600000));
    await prisma.$transaction((tx) => prepareCopy(tx, newObjectName));
    let newFileRecord;
    try {
      await this.fileService.copyObject(file.objectName, newObjectName);
      const actualSize = BigInt(await this.fileService.getObjectSize(newObjectName));
      if (actualSize !== file.size) throw new Error("Received object size changed; scan again before copying");
      newFileRecord = await prisma.$transaction(
        async (tx) => {
          await checkOwnerQuota(tx, creatorId, actualSize, newObjectName);
          await commitCopy(tx, newObjectName);
          await tx.uploadReservation.deleteMany({ where: { objectName: newObjectName } });
          const { baseName, extension } = parseFileName(file.name);
          return tx.file.create({
            data: {
              name: await generateUniqueFileName(baseName, extension, creatorId, null, undefined, tx),
              description: file.description || `Copied from: ${file.reverseShare.name || "Unnamed"}`,
              extension: file.extension,
              size: actualSize,
              objectName: newObjectName,
              userId: creatorId,
              // The copy is the same bytes: what the scan found stays true.
              scanStatus: file.scanStatus,
              scanDetail: file.scanDetail,
              scannedAt: file.scannedAt,
            },
          });
        },
        { timeout: 30000 }
      );
    } catch (error) {
      await abandonCopy(newObjectName);
      await prisma.$transaction(async (tx) => {
        await queueDeletion(tx, newObjectName);
        await tx.uploadReservation.deleteMany({ where: { objectName: newObjectName } });
      });
      await sweepStorageCleanup(new Date());
      throw error;
    }
    await noteStorageUsage(creatorId);

    return {
      id: newFileRecord.id,
      name: newFileRecord.name,
      description: newFileRecord.description,
      extension: newFileRecord.extension,
      size: newFileRecord.size.toString(),
      objectName: newFileRecord.objectName,
      userId: newFileRecord.userId,
      createdAt: newFileRecord.createdAt.toISOString(),
      updatedAt: newFileRecord.updatedAt.toISOString(),
    };
  }

  private generateSessionKey(reverseShareId: string, uploaderIdentifier: string): string {
    return `${reverseShareId}-${uploaderIdentifier}`;
  }

  private async sendBatchFileUploadNotification(reverseShare: any, uploaderName: string, fileNames: string[]) {
    try {
      const creator = await this.userService.getUserById(reverseShare.creatorId);
      const reverseShareName = reverseShare.name || "Unnamed Reverse Share";
      const fileCount = fileNames.length;

      await this.emailService.sendReverseShareBatchFileNotification(
        creator.email,
        reverseShareName,
        fileCount,
        fileNames,
        uploaderName
      );
    } catch (error) {
      console.error("Failed to send reverse share batch file notification:", error);
    }
  }

  private addFileToUploadSession(reverseShare: any, fileData: UploadToReverseShareInput, place: string | null) {
    const uploaderIdentifier = fileData.uploaderEmail || fileData.uploaderName || "anonymous";
    const sessionKey = this.generateSessionKey(reverseShare.id, uploaderIdentifier);
    const uploaderName = fileData.uploaderName || "Someone";

    const existingSession = this.uploadSessions.get(sessionKey);
    if (existingSession) {
      clearTimeout(existingSession.timeout);
      existingSession.files.push(fileData.name);
      existingSession.bytes += Number(fileData.size) || 0;
    } else {
      this.uploadSessions.set(sessionKey, {
        reverseShareId: reverseShare.id,
        uploaderName,
        uploaderEmail: fileData.uploaderEmail,
        files: [fileData.name],
        bytes: Number(fileData.size) || 0,
        place,
        timeout: null as any,
      });
    }

    const session = this.uploadSessions.get(sessionKey)!;
    session.timeout = setTimeout(async () => {
      this.uploadSessions.delete(sessionKey);
      // One line per batch of files a sender uploads, not one per file.
      await recordActivity(
        {
          action: "receive.files_received",
          ownerId: reverseShare.creatorId,
          subject: reverseShare.name,
          subjectId: reverseShare.id,
          amount: session.files.length,
          detail: String(session.bytes),
          actorName: fileData.uploaderName || null,
        },
        { place: session.place }
      );
      void afterFilesReceived({
        reverseShare,
        uploaderName: session.uploaderName,
        files: session.files,
        bytes: session.bytes,
        place: session.place,
      });
      await this.sendBatchFileUploadNotification(reverseShare, session.uploaderName, session.files);
    }, 5000);
  }

  private formatReverseShareResponse(reverseShare: ReverseShareData) {
    const result = {
      id: reverseShare.id,
      name: reverseShare.name,
      description: reverseShare.description,
      expiration: reverseShare.expiration?.toISOString() || null,
      maxFiles: reverseShare.maxFiles,
      maxFileSize: reverseShare.maxFileSize ? Number(reverseShare.maxFileSize) : null,
      allowedFileTypes: reverseShare.allowedFileTypes,
      pageLayout: reverseShare.pageLayout,
      isActive: reverseShare.isActive,
      hasPassword: !!reverseShare.password,
      createdAt: reverseShare.createdAt.toISOString(),
      updatedAt: reverseShare.updatedAt.toISOString(),
      creatorId: reverseShare.creatorId,
      remindBeforeExpiry: (reverseShare as { remindBeforeExpiry?: boolean }).remindBeforeExpiry ?? false,
      files: (reverseShare.files || []).map((file: any) => ({
        id: file.id,
        name: file.name,
        description: file.description,
        extension: file.extension,
        size: file.size.toString(),
        objectName: file.objectName,
        uploaderEmail: file.uploaderEmail,
        uploaderName: file.uploaderName,
        reverseShareId: file.reverseShareId,
        ...scanFieldsOf(file),
        createdAt: file.createdAt.toISOString(),
        updatedAt: file.updatedAt.toISOString(),
      })),
      alias: reverseShare.alias
        ? {
            id: reverseShare.alias.id,
            alias: reverseShare.alias.alias,
            reverseShareId: reverseShare.alias.reverseShareId,
            createdAt: reverseShare.alias.createdAt.toISOString(),
            updatedAt: reverseShare.alias.updatedAt.toISOString(),
          }
        : null,
      nameFieldRequired: reverseShare.nameFieldRequired,
      emailFieldRequired: reverseShare.emailFieldRequired,
    };

    return result;
  }

  // Helper method to validate reverse share access (reduces duplication)
  private async validateReverseShareAccessByAlias(alias: string, password?: string) {
    const reverseShare = await this.reverseShareRepository.findByAlias(alias);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    if (!reverseShare.isActive) {
      throw new Error("Reverse share is inactive");
    }

    if (reverseShare.expiration && new Date(reverseShare.expiration) < new Date()) {
      throw new Error("Reverse share has expired");
    }

    if (reverseShare.password) {
      if (!password) {
        throw new Error("Password required");
      }
      const isValidPassword = await this.reverseShareRepository.comparePassword(password, reverseShare.password);
      if (!isValidPassword) {
        throw new Error("Invalid password");
      }
    }

    return reverseShare;
  }

  // Multipart upload methods for reverse shares
  async createMultipartUploadByAlias(
    alias: string,
    filename: string,
    extension: string,
    password?: string,
    size?: number
  ): Promise<{ uploadId: string; objectName: string }> {
    const share = await this.validateReverseShareAccessByAlias(alias, password);
    const fullName = `${filename}.${extension}`;
    if (size === undefined) throw new Error("File size is required");
    await this.validateUploadMetadata(share, { filename: fullName, extension, size });
    const objectName = `pending-reverse/${share.id}/${randomUUID()}`;
    await reserveUpload(share.creatorId, objectName, BigInt(size), new Date(Date.now() + 3600000), "pending");
    let uploadId;
    try {
      uploadId = await this.fileService.createMultipartUpload(objectName);
    } catch (error) {
      await prisma.$transaction(async (tx) => {
        await queueDeletion(tx, objectName, "pending");
        await tx.uploadReservation.deleteMany({ where: { objectName } });
      });
      throw error;
    }
    await prisma.uploadReservation.update({ where: { objectName }, data: { uploadId } });
    await prisma.reverseUpload.create({
      data: {
        objectName,
        filename: fullName,
        size: BigInt(size),
        reverseShareId: share.id,
        uploadId,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    return {
      uploadId,
      objectName,
    };
  }

  async getMultipartPartUrlByAlias(
    alias: string,
    uploadId: string,
    objectName: string,
    partNumber: number,
    password?: string
  ): Promise<{ url: string }> {
    const share = await this.validateReverseShareAccessByAlias(alias, password);
    const grant = await prisma.reverseUpload.findUnique({ where: { objectName } });
    assertUploadGrant(grant, share.id, uploadId);

    // A visitor is held to the size they gave: each part is signed for its own length and no more.
    const length = partLength(Number(grant?.size), partNumber);
    if (length === null) throw new Error("The file has no such part");

    const expires = parseInt(env.PRESIGNED_URL_EXPIRATION);
    const url = await this.fileService.getPresignedPartUrl(objectName, uploadId, partNumber, expires, length);

    // A large file can take longer than an hour, so every part gives the upload another one.
    const expiresAt = new Date(Date.now() + 3600000);
    await prisma.$transaction([
      prisma.reverseUpload.updateMany({ where: { objectName }, data: { expiresAt } }),
      prisma.uploadReservation.updateMany({ where: { objectName }, data: { expiresAt } }),
    ]);
    return { url };
  }

  async completeMultipartUploadByAlias(
    alias: string,
    uploadId: string,
    objectName: string,
    parts: Array<{ PartNumber: number; ETag: string }>,
    password?: string
  ): Promise<{ message: string; objectName: string }> {
    const share = await this.validateReverseShareAccessByAlias(alias, password);
    assertUploadGrant(await prisma.reverseUpload.findUnique({ where: { objectName } }), share.id, uploadId);

    await this.fileService.completeMultipartUpload(objectName, uploadId, parts);

    return {
      message: "Multipart upload completed successfully",
      objectName,
    };
  }

  async abortMultipartUploadByAlias(
    alias: string,
    uploadId: string,
    objectName: string,
    password?: string
  ): Promise<{ message: string }> {
    const share = await this.validateReverseShareAccessByAlias(alias, password);
    assertUploadGrant(await prisma.reverseUpload.findUnique({ where: { objectName } }), share.id, uploadId);

    await prisma.$transaction(async (tx) => {
      const grant = await tx.reverseUpload.findUniqueOrThrow({ where: { objectName } });
      await queueDeletion(tx, objectName, uploadId, grant.expiresAt);
      await tx.reverseUpload.delete({ where: { objectName } });
      await tx.uploadReservation.deleteMany({ where: { objectName } });
    });
    await sweepStorageCleanup(new Date());

    return {
      message: "Multipart upload aborted successfully",
    };
  }

  private formatFileResponse(file: any) {
    return {
      id: file.id,
      name: file.name,
      description: file.description,
      extension: file.extension,
      size: file.size.toString(),
      objectName: file.objectName,
      uploaderEmail: file.uploaderEmail,
      uploaderName: file.uploaderName,
      reverseShareId: file.reverseShareId,
      ...scanFieldsOf(file),
      createdAt: file.createdAt.toISOString(),
      updatedAt: file.updatedAt.toISOString(),
    };
  }

  async getReverseShareMetadataByAlias(alias: string) {
    const reverseShare = await this.reverseShareRepository.findByAlias(alias);
    if (!reverseShare) {
      throw new Error("Reverse share not found");
    }

    // Check if reverse share is expired
    const isExpired = reverseShare.expiration ? new Date(reverseShare.expiration) < new Date() : false;

    // Check if inactive
    const isInactive = !reverseShare.isActive;

    const hasPassword = !!reverseShare.password;

    return {
      // The name is the title of the preview; the rest waits for the password.
      name: reverseShare.name,
      description: hasPassword ? null : reverseShare.description,
      totalFiles: hasPassword ? 0 : (reverseShare.files?.length ?? 0),
      hasPassword,
      isExpired,
      isInactive,
      maxFiles: hasPassword ? null : reverseShare.maxFiles,
    };
  }
}
