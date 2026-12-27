import { randomUUID } from "node:crypto";
import { FastifyReply, FastifyRequest } from "fastify";

import { env } from "../../env";
import { assertName, nameProblem } from "../../shared/item-name";
import { prisma } from "../../shared/prisma";
import { RefusedError } from "../../shared/refused";
import { getSharePassword } from "../../shared/share-password";
import { liveFolderOf, notDeleted } from "../../shared/trash";
import { generateUniqueFileName, MOVE_TRANSACTION, parseFileName } from "../../utils/file-name-generator";
import { getContentType } from "../../utils/mime-types";
import { actorOf, recordVisitorActivity } from "../activity/activity";
import { noteStorageUsage } from "../activity/notifications";
import { afterShareDownload } from "../activity/notify";
import { capioSourceOf, isApiKeyRequest, keepsOnDelete } from "../capio/caller";
import { capioFolderOf } from "../capio/folder";
import { sourceFieldsOf } from "../capio/source";
import { ConfigService } from "../config/service";
import { callerOf, readableShares, sendGroupRefusal, type Caller } from "../group/access";
import { kickScanQueue } from "../scan/queue";
import { initialScanFields, isBlockedByScan, isBlockedByScanNow, scanFieldsOf, sendFileBlocked } from "../scan/status";
import { checkOwnerQuota, ownerUsage, reserveUpload } from "../storage/accounting";
import { abandonCopy, commitCopy, prepareCopy, queueDeletion, sweepStorageCleanup } from "../storage/cleanup";
import { exceedsLimit, storageLimitOf } from "../storage/limit";
import { moveFileToTrash } from "../trash/service";
import { dispositionFor } from "./disposition";
import { shouldCountDownload } from "./download-count";
import { downloadSeconds, passDownloadGate, TOO_MANY_PASSWORDS } from "./download-gate";
import {
  CheckFileInput,
  CheckFileSchema,
  ListFilesInput,
  ListFilesSchema,
  MoveFileInput,
  MoveFileSchema,
  RegisterFileInput,
  RegisterFileSchema,
  UpdateFileInput,
  UpdateFileSchema,
} from "./dto";
import { embedCacheSeconds, embedLifetime, isPubliclyEmbeddable } from "./embed-access";
import { embedKindOf } from "./embed-kind";
import { pageOfFiles } from "./file-page";
import { canPreview, MEDIA_PREVIEW_REFUSED, refusesMediaPreview } from "./media-preview";
import { isOwnedMultipartObject } from "./multipart-access";
import { isOwnObjectName, newUploadName } from "./object-name";
import { parseRange } from "./object-range";
import { FileService } from "./service";
import { folderAndAncestorIds } from "./share-access";
import { storedSizeOf } from "./stored-size";
import { registerFailure, uploadEnded, uploadRefusal } from "./upload-refusal";

/** A private file, or the link to one, is never kept by a browser or a proxy on the way. */
const PRIVATE_ANSWER = "private, no-store";

export class FileController {
  private fileService = new FileService();
  private configService = new ConfigService();

  private refusesPreview(
    fileRecord: { name: string; userId: string },
    preview: string | undefined,
    requesterId: string | null
  ) {
    return refusesMediaPreview({
      isPreview: preview === "1",
      contentType: getContentType(fileRecord.name),
      isOwner: requesterId === fileRecord.userId,
    });
  }

  /** A counted download through a share: a line in the log, and word to the maker if they asked. */
  private async recordShareDownload(
    request: FastifyRequest,
    file: { id: string; name: string; downloads: number },
    shares: Array<{ id: string }>,
    admitted: ReadonlySet<string>,
    caller: Caller | null
  ) {
    try {
      const through = shares.find((share) => admitted.has(share.id)) ?? shares[0];
      if (!through) return;
      const share = await prisma.share.findUnique({
        where: { id: through.id },
        select: { id: true, name: true, creatorId: true, notifyOnDownload: true, groupId: true },
      });
      if (!share) return;
      const place = await recordVisitorActivity(
        request,
        {
          action: "share.downloaded",
          ownerId: share.creatorId,
          subject: share.name,
          subjectId: share.id,
          detail: file.name,
          // A member of a group share is known by name; a visitor of an open share stays unnamed.
          ...(caller && share.groupId ? await actorOf(caller.userId) : {}),
        },
        // The file is part of what makes a download its own line: three files, three lines.
        file.id
      );
      void afterShareDownload({
        share,
        fileName: file.name,
        downloads: file.downloads + 1,
        place,
      });
    } catch (error) {
      console.error("Error recording download:", error);
    }
  }

  private async getSharesForFile(fileRecord: { id: string; folderId: string | null; userId: string }) {
    const ownerFolders = fileRecord.folderId
      ? await prisma.folder.findMany({
          where: { userId: fileRecord.userId },
          select: { id: true, parentId: true },
        })
      : [];
    const folderIds = folderAndAncestorIds(fileRecord.folderId, ownerFolders);

    return prisma.share.findMany({
      where: {
        OR: [
          { files: { some: { id: fileRecord.id } } },
          ...(folderIds.length > 0
            ? [{ folders: { some: { id: { in: folderIds }, userId: fileRecord.userId } } }]
            : []),
        ],
      },
      include: { security: true, group: { select: { id: true, name: true } } },
    });
  }

  async getPresignedUrl(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const {
      filename,
      extension,
      size: declaredSize,
    } = request.query as { filename: string; extension: string; size?: number };

    if (!filename || !extension) {
      return reply.status(400).send({ error: "filename and extension are required" });
    }

    try {
      // JWT already verified by preValidation in routes.ts
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized" });
      }

      // Said before the bytes are sent, not after.
      const problem = nameProblem(filename);
      if (problem) return reply.status(400).send({ error: problem });

      const objectName = newUploadName(userId);
      const expires = parseInt(env.PRESIGNED_URL_EXPIRATION);

      const size = declaredSize === undefined ? await this.configService.unknownFileSize() : BigInt(declaredSize);
      await reserveUpload(userId, objectName, size, new Date(Date.now() + expires * 1000));
      let url;
      try {
        url = await this.fileService.getPresignedPutUrl(objectName, expires, declaredSize);
      } catch (error) {
        await prisma.uploadReservation.deleteMany({ where: { objectName } });
        throw error;
      }

      return reply.status(200).send({ url, objectName });
    } catch (error) {
      const refusal = uploadRefusal(error);
      if (refusal) return reply.status(refusal.status).send(refusal.body);
      console.error("Error in getPresignedUrl:", error);
      return reply.status(500).send({ error: "Internal server error" });
    }
  }

  async registerFile(request: FastifyRequest, reply: FastifyReply) {
    let failedFinalKey: string | undefined;
    let stagingKey: string | undefined;
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const input: RegisterFileInput = RegisterFileSchema.parse(request.body);

      const problem = nameProblem(input.name);
      if (problem) return reply.status(400).send({ error: problem });

      if (!isOwnObjectName(userId, input.objectName)) {
        return reply.status(400).send({ error: "That object name cannot be used." });
      }

      stagingKey = input.objectName;
      let fileRecord = await prisma.file.findFirst({
        where: { userId, OR: [{ sourceObjectName: input.objectName }, { objectName: input.objectName }] },
      });
      if (!fileRecord) {
        const stored = await storedSizeOf(this.fileService, input.objectName);
        if (stored.state === "unavailable")
          return reply.status(503).send({ error: "Storage did not answer. Please try again in a moment." });
        if (stored.state === "missing")
          return reply.status(400).send({ error: "The file was not found in storage. Upload it first." });
        if (input.folderId && !(await liveFolderOf(userId, input.folderId)))
          return reply.status(400).send({ error: "Folder not found or access denied." });
        const finalKey = `committed/${userId}/${randomUUID()}`;
        failedFinalKey = finalKey;
        await prisma.$transaction((tx) => prepareCopy(tx, finalKey));
        await this.fileService.copyObject(input.objectName, finalKey);
        const size = BigInt(await this.fileService.getObjectSize(finalKey));
        const max = BigInt(await this.configService.getValue("maxFileSize"));
        if (size > max) throw new Error("File size exceeds the maximum allowed size");
        // A capture Capio sends without a folder lands in the folder Capio, made when needed.
        const capio = capioSourceOf(request);
        const folderId = input.folderId || (capio ? (await capioFolderOf(userId)).id : undefined);
        const { baseName, extension } = parseFileName(input.name);
        fileRecord = await prisma.$transaction(
          async (tx) => {
            await tx.user.update({ where: { id: userId }, data: { id: userId } });
            const replay = await tx.file.findUnique({ where: { sourceObjectName: input.objectName } });
            if (replay) {
              if (replay.userId !== userId) throw new RefusedError("Object already registered");
              return replay;
            }
            await checkOwnerQuota(tx, userId, size, input.objectName);
            await commitCopy(tx, finalKey);
            const file = await tx.file.create({
              data: {
                name: await generateUniqueFileName(baseName, extension, userId, folderId, undefined, tx),
                description: input.description,
                extension: input.extension,
                size,
                objectName: finalKey,
                sourceObjectName: input.objectName,
                userId,
                folderId,
                ...capio,
                ...initialScanFields(size),
              },
            });
            const grant = await tx.uploadReservation.findUnique({ where: { objectName: input.objectName } });
            await queueDeletion(
              tx,
              input.objectName,
              grant?.uploadId,
              grant?.expiresAt ?? new Date(Date.now() + Number(env.PRESIGNED_URL_EXPIRATION) * 1000)
            );
            await tx.uploadReservation.deleteMany({ where: { objectName: input.objectName } });
            return file;
          },
          { timeout: 30000 }
        );
        if (fileRecord.objectName !== finalKey) await abandonCopy(finalKey);
        failedFinalKey = undefined;
        await sweepStorageCleanup(new Date());
      }
      if (fileRecord.scanStatus === "pending") kickScanQueue();

      await noteStorageUsage(userId);

      const fileResponse = {
        id: fileRecord.id,
        name: fileRecord.name,
        description: fileRecord.description,
        extension: fileRecord.extension,
        size: fileRecord.size.toString(),
        objectName: fileRecord.objectName,
        userId: fileRecord.userId,
        folderId: fileRecord.folderId,
        ...scanFieldsOf(fileRecord),
        ...sourceFieldsOf(fileRecord),
        createdAt: fileRecord.createdAt,
        updatedAt: fileRecord.updatedAt,
      };

      return reply.status(201).send({
        file: fileResponse,
        message: "File registered successfully.",
      });
    } catch (error: any) {
      if (failedFinalKey) await abandonCopy(failedFinalKey);
      if (stagingKey && /Insufficient storage space|File size exceeds/.test(error.message)) {
        await prisma.$transaction(async (tx) => {
          const grant = await tx.uploadReservation.findUnique({ where: { objectName: stagingKey } });
          await queueDeletion(
            tx,
            stagingKey!,
            grant?.uploadId,
            grant?.expiresAt ?? new Date(Date.now() + Number(env.PRESIGNED_URL_EXPIRATION) * 1000)
          );
          await tx.uploadReservation.deleteMany({ where: { objectName: stagingKey } });
        });
      }
      await sweepStorageCleanup(new Date()).catch(console.error);
      console.error("Error in registerFile:", error);
      const failure = registerFailure(error);
      return reply.status(failure.status).send({ error: failure.error });
    }
  }

  async checkFile(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({
          error: "Unauthorized: a valid token is required to access this resource.",
          code: "unauthorized",
        });
      }

      const input: CheckFileInput = CheckFileSchema.parse(request.body);

      const problem = nameProblem(input.name);
      if (problem) return reply.status(400).send({ code: "invalidName", error: problem });

      const maxFileSize = BigInt(await this.configService.getValue("maxFileSize"));
      if (BigInt(input.size) > maxFileSize) {
        const maxSizeMB = Number(maxFileSize) / (1024 * 1024);
        return reply.status(400).send({
          code: "fileSizeExceeded",
          error: `File size exceeds the maximum allowed size of ${maxSizeMB}MB`,
          details: maxSizeMB.toString(),
        });
      }

      const maxTotalStorage = await storageLimitOf(userId);

      const currentStorage = await ownerUsage(userId);

      if (exceedsLimit(currentStorage + BigInt(input.size), maxTotalStorage)) {
        const availableSpace = Math.max(0, Number(maxTotalStorage - currentStorage)) / (1024 * 1024);
        return reply.status(400).send({
          error: `Insufficient storage space. You have ${availableSpace.toFixed(2)}MB available`,
          code: "insufficientStorage",
          details: availableSpace.toFixed(2),
        });
      }

      // Check for duplicate filename and provide the suggested unique name
      const { baseName, extension } = parseFileName(input.name);
      const uniqueName = await generateUniqueFileName(baseName, extension, userId, input.folderId);

      // Include suggestedName in response if the name was changed
      const response: any = {
        message: "File checks succeeded.",
      };

      if (uniqueName !== input.name) {
        response.suggestedName = uniqueName;
      }

      return reply.status(201).send(response);
    } catch (error: any) {
      console.error("Error in checkFile:", error);
      return reply.status(400).send({ error: error.message });
    }
  }

  async getDownloadUrl(request: FastifyRequest, reply: FastifyReply) {
    reply.header("Cache-Control", PRIVATE_ANSWER);
    try {
      const { objectName, preview, ...query } = request.query as {
        objectName: string;
        password?: string;
        preview?: string;
      };
      const password = getSharePassword(request) ?? query.password;

      if (!objectName) {
        return reply.status(400).send({ error: "The 'objectName' parameter is required." });
      }

      const fileRecord = await prisma.file.findFirst({ where: { objectName, ...notDeleted } });

      if (!fileRecord) {
        return reply.status(404).send({ error: "File not found." });
      }

      const caller = await callerOf(request);
      const { readable: shares, refusal } = readableShares(await this.getSharesForFile(fileRecord), caller);
      if (refusal) return sendGroupRefusal(reply, refusal);

      const { opened, admitted, isLimited } = await passDownloadGate(request, shares, password);

      const requesterId = caller?.userId ?? null;

      const isOwner = requesterId !== null && fileRecord.userId === requesterId;

      if (isLimited && !isOwner) return reply.status(429).send({ error: TOO_MANY_PASSWORDS });

      if (opened.length === 0 && !isOwner) {
        return reply.status(401).send({ error: "Unauthorized access to file." });
      }

      if (await isBlockedByScanNow(fileRecord)) return sendFileBlocked(reply, fileRecord);

      if (this.refusesPreview(fileRecord, preview, requesterId)) {
        return reply.status(403).send({ error: MEDIA_PREVIEW_REFUSED });
      }

      const fileName = fileRecord.name;
      const expires = downloadSeconds(shares, isOwner ? [] : opened);

      // Always use presigned URLs (works for both internal and external storage)
      const url = await this.fileService.getPresignedGetUrl(objectName, expires, fileName);

      // Handing out a presigned URL is where a download is counted: the bytes come straight
      // from storage after this, so this is the last point the application sees. A preview
      // asks for the same URL and says so, which is the only way to tell the two apart.
      if (
        shouldCountDownload({
          isPreview: preview === "1" && canPreview(getContentType(fileRecord.name)),
          isOwner,
        })
      ) {
        await prisma.file
          .update({ where: { id: fileRecord.id }, data: { downloads: { increment: 1 } } })
          .catch((error) => console.error("Error counting download:", error));
        await this.recordShareDownload(request, fileRecord, opened, admitted, caller);
      }

      return reply.send({ url, expiresIn: expires });
    } catch (error) {
      console.error("Error in getDownloadUrl:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  async downloadFile(request: FastifyRequest, reply: FastifyReply) {
    reply.header("Cache-Control", PRIVATE_ANSWER);
    try {
      const { objectName, preview, ...query } = request.query as {
        objectName: string;
        password?: string;
        preview?: string;
      };
      const password = getSharePassword(request) ?? query.password;

      if (!objectName) {
        return reply.status(400).send({ error: "The 'objectName' parameter is required." });
      }

      const fileRecord = await prisma.file.findFirst({ where: { objectName, ...notDeleted } });

      if (!fileRecord) {
        if (objectName.startsWith("reverse-shares/")) {
          const reverseShareFile = await prisma.reverseShareFile.findFirst({
            where: { objectName },
            include: {
              reverseShare: true,
            },
          });

          if (!reverseShareFile) {
            return reply.status(404).send({ error: "File not found." });
          }

          try {
            await request.jwtVerify();
            const userId = (request as any).user?.userId;

            if (!userId || reverseShareFile.reverseShare.creatorId !== userId) {
              return reply.status(401).send({ error: "Unauthorized access to file." });
            }
          } catch (err) {
            return reply.status(401).send({ error: "Unauthorized access to file." });
          }

          if (isBlockedByScan(reverseShareFile)) return sendFileBlocked(reply, reverseShareFile);

          // Stream from S3/storage system
          const stream = await this.fileService.getObjectStream(objectName);
          const contentType = getContentType(reverseShareFile.name);
          const fileName = reverseShareFile.name;

          reply.header("Content-Type", contentType);
          reply.header(
            "Content-Disposition",
            `${dispositionFor(contentType)}; filename="${encodeURIComponent(fileName)}"`
          );
          if (dispositionFor(contentType) === "attachment") reply.header("Content-Security-Policy", "sandbox");
          reply.header("Content-Length", reverseShareFile.size.toString());

          return reply.send(stream);
        }

        return reply.status(404).send({ error: "File not found." });
      }

      const caller = await callerOf(request);
      const { readable: shares, refusal } = readableShares(await this.getSharesForFile(fileRecord), caller);
      if (refusal) return sendGroupRefusal(reply, refusal);

      const { opened, admitted, isLimited } = await passDownloadGate(request, shares, password);

      const requesterId = caller?.userId ?? null;

      const isOwner = requesterId !== null && fileRecord.userId === requesterId;

      if (isLimited && !isOwner) return reply.status(429).send({ error: TOO_MANY_PASSWORDS });

      if (opened.length === 0 && !isOwner) {
        return reply.status(401).send({ error: "Unauthorized access to file." });
      }

      if (await isBlockedByScanNow(fileRecord)) return sendFileBlocked(reply, fileRecord);

      if (this.refusesPreview(fileRecord, preview, requesterId)) {
        return reply.status(403).send({ error: MEDIA_PREVIEW_REFUSED });
      }

      if (
        shouldCountDownload({
          range: request.headers.range,
          isPreview: preview === "1" && canPreview(getContentType(fileRecord.name)),
          isOwner,
        })
      ) {
        // A failed count must never cost the visitor their download.
        await prisma.file
          .update({ where: { id: fileRecord.id }, data: { downloads: { increment: 1 } } })
          .catch((error) => console.error("Error counting download:", error));
        await this.recordShareDownload(request, fileRecord, opened, admitted, caller);
      }

      // Stream from S3/MinIO
      const stream = await this.fileService.getObjectStream(objectName);
      const contentType = getContentType(fileRecord.name);
      const fileName = fileRecord.name;

      reply.header("Content-Type", contentType);
      reply.header("Content-Disposition", `${dispositionFor(contentType)}; filename="${encodeURIComponent(fileName)}"`);
      if (dispositionFor(contentType) === "attachment") reply.header("Content-Security-Policy", "sandbox");
      reply.header("Content-Length", fileRecord.size.toString());

      return reply.send(stream);
    } catch (error) {
      console.error("Error in downloadFile:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  async listFiles(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const input: ListFilesInput = ListFilesSchema.parse(request.query);
      const { folderId, recursive: recursiveStr, limit, cursor } = input;
      const recursive = recursiveStr === "false" ? false : true;

      let files: any[];
      let nextCursor: string | null | undefined;

      let targetFolderId: string | null;
      if (folderId === "null" || folderId === "" || !folderId) {
        targetFolderId = null; // Root folder
      } else {
        targetFolderId = folderId;
      }

      if (limit) {
        ({ files, nextCursor } = await pageOfFiles(userId, { folderId: targetFolderId, recursive }, { limit, cursor }));
      } else if (recursive) {
        if (targetFolderId === null) {
          files = await this.getAllUserFilesRecursively(userId);
        } else {
          const { FolderService } = await import("../folder/service.js");
          const folderService = new FolderService();
          files = await folderService.getAllFilesInFolder(targetFolderId, userId);
        }
      } else {
        files = await prisma.file.findMany({
          where: { userId, folderId: targetFolderId, ...notDeleted },
        });
      }

      const filesResponse = files.map((file: any) => ({
        id: file.id,
        name: file.name,
        description: file.description,
        extension: file.extension,
        size: typeof file.size === "bigint" ? file.size.toString() : file.size,
        objectName: file.objectName,
        userId: file.userId,
        folderId: file.folderId,
        relativePath: file.relativePath || null,
        downloads: file.downloads ?? 0,
        ...scanFieldsOf(file),
        ...sourceFieldsOf(file),
        createdAt: file.createdAt,
        updatedAt: file.updatedAt,
      }));

      return reply.send({ files: filesResponse, nextCursor });
    } catch (error) {
      console.error("Error in listFiles:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  async deleteFile(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const { id } = request.params as { id: string };
      if (!id) {
        return reply.status(400).send({ error: "The 'id' parameter is required." });
      }

      const fileRecord = await prisma.file.findFirst({ where: { id, ...notDeleted } });
      if (!fileRecord) {
        return reply.status(404).send({ error: "File not found." });
      }

      const userId = (request as any).user?.userId;
      if (fileRecord.userId !== userId) {
        return reply.status(403).send({ error: "Access denied." });
      }

      // The owner kept this file after its link ends: the app that deletes it hears it is gone.
      if (keepsOnDelete(fileRecord, isApiKeyRequest(request))) {
        return reply.send({ message: "File deleted successfully." });
      }

      // To the trash; the object leaves storage when it is deleted for good from there.
      await moveFileToTrash(id, new Date());

      return reply.send({ message: "File deleted successfully." });
    } catch (error) {
      console.error("Error in deleteFile:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  async updateFile(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const { id } = request.params as { id: string };
      const userId = (request as any).user?.userId;

      if (!userId) {
        return reply.status(401).send({
          error: "Unauthorized: a valid token is required to access this resource.",
        });
      }

      const updateData = UpdateFileSchema.parse(request.body);

      const fileRecord = await prisma.file.findFirst({ where: { id, ...notDeleted } });

      if (!fileRecord) {
        return reply.status(404).send({ error: "File not found." });
      }

      if (fileRecord.userId !== userId) {
        return reply.status(403).send({ error: "Access denied." });
      }

      const updatedFile = await prisma.file.update({
        where: { id },
        data: { ...updateData, ...(await this.renamed(fileRecord, updateData.name)) },
      });

      const fileResponse = {
        id: updatedFile.id,
        name: updatedFile.name,
        description: updatedFile.description,
        extension: updatedFile.extension,
        size: updatedFile.size.toString(),
        objectName: updatedFile.objectName,
        userId: updatedFile.userId,
        folderId: updatedFile.folderId,
        createdAt: updatedFile.createdAt,
        updatedAt: updatedFile.updatedAt,
      };

      return reply.send({
        file: fileResponse,
        message: "File updated successfully.",
      });
    } catch (error: any) {
      console.error("Error in updateFile:", error);
      return reply.status(400).send({ error: error.message });
    }
  }

  /** The fields of a rename: a free name, and the extension that belongs to it. The same name is no rename. */
  private async renamed(file: { id: string; name: string; userId: string; folderId: string | null }, name?: string) {
    if (name === undefined || name === file.name) return {};
    assertName(name);
    const { baseName, extension } = parseFileName(name);
    const free = await generateUniqueFileName(baseName, extension, file.userId, file.folderId, file.id);
    return { name: free, extension: free.split(".").pop() };
  }

  async moveFile(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;

      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { id } = request.params as { id: string };
      const input: MoveFileInput = MoveFileSchema.parse(request.body);

      const existingFile = await prisma.file.findFirst({
        where: { id, userId, ...notDeleted },
      });

      if (!existingFile) {
        return reply.status(404).send({ error: "File not found." });
      }

      if (input.folderId && !(await liveFolderOf(userId, input.folderId))) {
        return reply.status(400).send({ error: "Target folder not found." });
      }

      const updatedFile = await prisma.$transaction(async (tx) => {
        // A write first: two moves at the same time then wait for each other, and see each other's names.
        const { name } = await tx.file.update({ where: { id }, data: { folderId: input.folderId } });
        const { baseName, extension } = parseFileName(name);
        const free = await generateUniqueFileName(baseName, extension, userId, input.folderId, id, tx);
        return tx.file.update({ where: { id }, data: { name: free } });
      }, MOVE_TRANSACTION);

      const fileResponse = {
        id: updatedFile.id,
        name: updatedFile.name,
        description: updatedFile.description,
        extension: updatedFile.extension,
        size: updatedFile.size.toString(),
        objectName: updatedFile.objectName,
        userId: updatedFile.userId,
        folderId: updatedFile.folderId,
        createdAt: updatedFile.createdAt,
        updatedAt: updatedFile.updatedAt,
      };

      return reply.send({
        file: fileResponse,
        message: "File moved successfully.",
      });
    } catch (error: any) {
      console.error("Error moving file:", error);
      return reply.status(400).send({ error: error.message });
    }
  }

  /**
   * The one gate of the public embed routes: the file behind an id when anybody may have it,
   * or null after the refusal has been sent. The file itself and its details go through here,
   * so the two can never answer differently.
   */
  private async findEmbeddable(request: FastifyRequest, reply: FastifyReply) {
    const { id } = request.params as { id: string };

    if (!id) {
      reply.status(400).send({ error: "File ID is required." });
      return null;
    }

    const fileRecord = await prisma.file.findFirst({
      where: { id, ...notDeleted },
      include: {
        shares: {
          select: {
            groupId: true,
            createdAt: true,
            expiration: true,
            views: true,
            security: { select: { password: true, maxViews: true } },
          },
        },
      },
    });

    if (!fileRecord || !isPubliclyEmbeddable(fileRecord.shares)) {
      reply.status(404).send({ error: "File not found." });
      return null;
    }

    if (await isBlockedByScanNow(fileRecord)) {
      sendFileBlocked(reply, fileRecord);
      return null;
    }

    const kind = embedKindOf(fileRecord.extension);

    if (!kind) {
      reply.status(403).send({ error: "Embed is only allowed for images, videos, and audio files." });
      return null;
    }

    return { fileRecord, kind };
  }

  async embedFile(request: FastifyRequest, reply: FastifyReply) {
    try {
      const embeddable = await this.findEmbeddable(request, reply);
      if (!embeddable) return reply;
      const { fileRecord } = embeddable;

      const size = Number(fileRecord.size);
      const range = parseRange(request.headers.range, size);
      reply.header("Accept-Ranges", "bytes");
      if (range === "outside") {
        return reply
          .status(416)
          .header("Content-Range", `bytes */${size}`)
          .send({ error: "The file has no such part." });
      }

      const stream = range
        ? await this.fileService.getObjectRange(fileRecord.objectName, range)
        : await this.fileService.getObjectStream(fileRecord.objectName);
      if (range) reply.status(206).header("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
      const contentType = getContentType(fileRecord.name);
      const fileName = fileRecord.name;

      reply.header("Content-Type", contentType);
      reply.header("Content-Disposition", `${dispositionFor(contentType)}; filename="${encodeURIComponent(fileName)}"`);
      if (dispositionFor(contentType) === "attachment") reply.header("Content-Security-Policy", "sandbox");
      reply.header("Content-Length", range ? range.end - range.start + 1 : size);
      reply.header("Cache-Control", `public, max-age=${embedCacheSeconds(fileRecord.shares)}`);

      return reply.send(stream);
    } catch (error) {
      console.error("Error in embedFile:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  /** What a page around an embedded file shows next to it. Never more than the file itself gives away. */
  async embedInfo(request: FastifyRequest, reply: FastifyReply) {
    try {
      const embeddable = await this.findEmbeddable(request, reply);
      if (!embeddable) return reply;
      const { fileRecord, kind } = embeddable;

      reply.header("Cache-Control", "no-store");
      const lifetime = embedLifetime(fileRecord.shares);
      return reply.send({
        name: fileRecord.name,
        size: Number(fileRecord.size),
        kind,
        sharedAt: lifetime?.sharedAt?.toISOString() ?? null,
        expiresAt: lifetime?.expiresAt?.toISOString() ?? null,
      });
    } catch (error) {
      console.error("Error in embedInfo:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  private async getAllUserFilesRecursively(userId: string): Promise<any[]> {
    const rootFiles = await prisma.file.findMany({
      where: { userId, folderId: null, ...notDeleted },
    });

    const rootFolders = await prisma.folder.findMany({
      where: { userId, parentId: null, ...notDeleted },
      select: { id: true },
    });

    let allFiles = [...rootFiles];

    if (rootFolders.length > 0) {
      const { FolderService } = await import("../folder/service.js");
      const folderService = new FolderService();

      for (const folder of rootFolders) {
        const folderFiles = await folderService.getAllFilesInFolder(folder.id, userId);
        allFiles = [...allFiles, ...folderFiles];
      }
    }

    return allFiles;
  }

  // Multipart upload endpoints
  async createMultipartUpload(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized" });
      }

      const { filename, extension, size } = request.body as { filename: string; extension: string; size?: number };

      if (!filename || !extension) {
        return reply.status(400).send({ error: "filename and extension are required" });
      }

      const problem = nameProblem(filename);
      if (problem) return reply.status(400).send({ error: problem });

      const objectName = newUploadName(userId);

      await reserveUpload(
        userId,
        objectName,
        size === undefined ? await this.configService.unknownFileSize() : BigInt(size),
        new Date(Date.now() + 3600000),
        "pending"
      );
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

      return reply.status(200).send({
        uploadId,
        objectName,
        message: "Multipart upload initialized",
      });
    } catch (error) {
      const refusal = uploadRefusal(error);
      if (refusal) return reply.status(refusal.status).send(refusal.body);
      console.error("[Multipart] Error creating multipart upload:", error);
      return reply.status(500).send({ error: "Failed to create multipart upload" });
    }
  }

  async getMultipartPartUrl(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized" });
      }

      const { uploadId, objectName, partNumber } = request.query as {
        uploadId: string;
        objectName: string;
        partNumber: string;
      };

      if (!uploadId || !objectName || !partNumber) {
        return reply.status(400).send({ error: "uploadId, objectName, and partNumber are required" });
      }

      if (!isOwnedMultipartObject(userId, objectName)) {
        return reply.status(403).send({ error: "Upload does not belong to this user" });
      }

      const partNum = parseInt(partNumber);
      if (isNaN(partNum) || partNum < 1 || partNum > 10000) {
        return reply.status(400).send({ error: "partNumber must be between 1 and 10000" });
      }

      // A large file can take longer than an hour, so every part gives the upload another one.
      const open = await prisma.uploadReservation.updateMany({
        where: { objectName, uploadId, ownerId: userId, expiresAt: { gt: new Date() } },
        data: { expiresAt: new Date(Date.now() + 3600000) },
      });
      if (open.count === 0) throw uploadEnded();

      const expires = parseInt(env.PRESIGNED_URL_EXPIRATION);

      const url = await this.fileService.getPresignedPartUrl(objectName, uploadId, partNum, expires);

      return reply.status(200).send({ url });
    } catch (error) {
      const refusal = uploadRefusal(error);
      if (refusal) return reply.status(refusal.status).send(refusal.body);
      console.error("[Multipart] Error getting part URL:", error);
      return reply.status(500).send({ error: "Failed to get presigned URL for part" });
    }
  }

  async completeMultipartUpload(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized" });
      }

      const { uploadId, objectName, parts } = request.body as {
        uploadId: string;
        objectName: string;
        parts: Array<{ PartNumber: number; ETag: string }>;
      };

      if (!uploadId || !objectName || !parts || !Array.isArray(parts)) {
        return reply.status(400).send({ error: "uploadId, objectName, and parts are required" });
      }

      if (!isOwnedMultipartObject(userId, objectName)) {
        return reply.status(403).send({ error: "Upload does not belong to this user" });
      }

      await this.fileService.completeMultipartUpload(objectName, uploadId, parts);

      return reply.status(200).send({
        message: "Multipart upload completed successfully",
        objectName,
      });
    } catch (error) {
      const refusal = uploadRefusal(error);
      if (refusal) return reply.status(refusal.status).send(refusal.body);
      console.error("[Multipart] Error completing multipart upload:", error);
      return reply.status(500).send({ error: "Failed to complete multipart upload" });
    }
  }

  async abortMultipartUpload(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized" });
      }

      const { uploadId, objectName } = request.body as {
        uploadId: string;
        objectName: string;
      };

      if (!uploadId || !objectName) {
        return reply.status(400).send({ error: "uploadId and objectName are required" });
      }

      if (!isOwnedMultipartObject(userId, objectName)) {
        return reply.status(403).send({ error: "Upload does not belong to this user" });
      }

      await prisma.$transaction(async (tx) => {
        const grant = await tx.uploadReservation.findUnique({ where: { objectName } });
        await queueDeletion(tx, objectName, uploadId, grant?.expiresAt);
        await tx.uploadReservation.deleteMany({ where: { objectName, ownerId: userId } });
      });
      await sweepStorageCleanup(new Date());

      return reply.status(200).send({
        message: "Multipart upload aborted successfully",
      });
    } catch (error) {
      console.error("[Multipart] Error aborting multipart upload:", error);
      return reply.status(500).send({ error: "Failed to abort multipart upload" });
    }
  }
}
