import { FastifyReply, FastifyRequest } from "fastify";

import { prisma } from "../../shared/prisma";
import { getSharePassword } from "../../shared/share-password";
import { notDeleted } from "../../shared/trash";
import { downloadSeconds, passDownloadGate, TOO_MANY_PASSWORDS } from "../file/download-gate";
import { FileService } from "../file/service";
import { callerOf, GroupRefusal, mayReadShare, sendGroupRefusal } from "../group/access";
import { blockedByScanNow, scanFieldsOf } from "../scan/status";
import { isFolderIncludedInShare } from "./share-access";

const OPEN_FIRST = "Open the share first: it has a view limit.";

type SharedFolder = {
  id: string;
  name: string;
  description: string | null;
  objectName: string;
  parentId: string | null;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
};

export class FolderShareController {
  private fileService = new FileService();

  private getPassword(request: FastifyRequest): string | undefined {
    const queryPassword = (request.query as { password?: string } | undefined)?.password;
    return getSharePassword(request) || queryPassword;
  }

  private async authorizeShare(request: FastifyRequest, shareId: string) {
    const share = await prisma.share.findUnique({
      where: { id: shareId },
      include: {
        security: true,
        group: { select: { id: true, name: true } },
        folders: {
          select: { id: true, parentId: true, userId: true },
        },
      },
    });

    if (!share) throw new Error("Share not found");
    const caller = await callerOf(request);
    const verdict = mayReadShare(share, caller);
    if (!verdict.allowed) throw new GroupRefusal(verdict);
    if (share.expiration && share.expiration <= new Date()) throw new Error("Share has expired");

    const password = this.getPassword(request);
    const { opened, isLimited } = await passDownloadGate(request, [share], password);
    if (opened.length > 0) return share;
    if (isLimited) throw new Error(TOO_MANY_PASSWORDS);

    if (share.security?.maxViews != null) {
      // The maker's own visits are never counted, so the limit cannot be asked of them.
      if (caller && caller.userId === share.creatorId) return share;
      throw new Error(share.views >= share.security.maxViews ? "Share has reached maximum views" : OPEN_FIRST);
    }
    throw new Error(password ? "Invalid password" : "Password required");
  }

  private async getSharedFolderGraph(share: {
    creatorId: string | null;
    folders: Array<{ id: string; parentId: string | null; userId: string }>;
  }) {
    if (!share.creatorId) throw new Error("Folder not found");

    const folders = await prisma.folder.findMany({
      where: { userId: share.creatorId, ...notDeleted },
      orderBy: { name: "asc" },
    });
    const parents = new Map(folders.map((folder) => [folder.id, folder.parentId]));
    const sharedRootIds = new Set(share.folders.map((folder) => folder.id));
    return { folders, parents, sharedRootIds };
  }

  private serializeFolder(folder: SharedFolder) {
    return {
      id: folder.id,
      name: folder.name,
      description: folder.description,
      parentId: folder.parentId,
      createdAt: folder.createdAt,
      updatedAt: folder.updatedAt,
    };
  }

  private serializeFile(file: any, url?: string) {
    return {
      id: file.id,
      name: file.name,
      description: file.description,
      extension: file.extension,
      size: file.size.toString(),
      objectName: file.objectName,
      folderId: file.folderId,
      ...scanFieldsOf(file),
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
      ...(url ? { url } : {}),
    };
  }

  async getFolderContents(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { shareId, folderId } = request.params as { shareId: string; folderId: string };
      const share = await this.authorizeShare(request, shareId);
      const graph = await this.getSharedFolderGraph(share);

      if (!isFolderIncludedInShare(folderId, graph.sharedRootIds, graph.parents)) {
        return reply.status(404).send({ error: "Folder not found." });
      }

      const folder = graph.folders.find((candidate) => candidate.id === folderId);
      if (!folder) return reply.status(404).send({ error: "Folder not found." });

      const [folders, files] = await Promise.all([
        prisma.folder.findMany({
          where: { userId: share.creatorId!, parentId: folderId, ...notDeleted },
          orderBy: { name: "asc" },
        }),
        prisma.file.findMany({
          where: { userId: share.creatorId!, folderId, ...notDeleted },
          orderBy: { name: "asc" },
        }),
      ]);

      return reply.send({
        folder: this.serializeFolder(folder),
        folders: folders.map((child) => this.serializeFolder(child)),
        files: files.map((file) => this.serializeFile(file)),
      });
    } catch (error: any) {
      return this.sendAccessError(reply, error);
    }
  }

  async downloadFolder(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { shareId, folderId } = request.params as { shareId: string; folderId: string };
      const share = await this.authorizeShare(request, shareId);
      const graph = await this.getSharedFolderGraph(share);

      if (!isFolderIncludedInShare(folderId, graph.sharedRootIds, graph.parents)) {
        return reply.status(404).send({ error: "Folder not found." });
      }

      const descendantIds = graph.folders
        .filter((folder) => isFolderIncludedInShare(folder.id, new Set([folderId]), graph.parents))
        .map((folder) => folder.id);
      const allFiles = await prisma.file.findMany({
        where: { userId: share.creatorId!, folderId: { in: descendantIds }, ...notDeleted },
        orderBy: { name: "asc" },
      });
      // A blocked file is left out, the rest is served: the page says how many are not available.
      const blocked = new Set((await blockedByScanNow(allFiles)).map((file) => file.id));
      const files = allFiles.filter((file) => !blocked.has(file.id));
      const expires = downloadSeconds([share], [share]);
      const filesWithUrls = await Promise.all(
        files.map(async (file) => ({
          ...this.serializeFile(file),
          url: await this.fileService.getPresignedGetUrl(file.objectName, expires, file.name),
        }))
      );

      reply.header("Cache-Control", "private, no-store");
      return reply.send({ files: filesWithUrls, expiresIn: expires, unavailable: blocked.size });
    } catch (error: any) {
      return this.sendAccessError(reply, error);
    }
  }

  private sendAccessError(reply: FastifyReply, error: Error) {
    if (error instanceof GroupRefusal) return sendGroupRefusal(reply, error.verdict);
    if (error.message === "Share not found" || error.message === "Folder not found") {
      return reply.status(404).send({ error: error.message });
    }
    if (error.message === "Share has expired") return reply.status(410).send({ error: error.message });
    if (error.message === "Share has reached maximum views") return reply.status(403).send({ error: error.message });
    if (error.message === TOO_MANY_PASSWORDS) return reply.status(429).send({ error: error.message });
    if (["Password required", "Invalid password", OPEN_FIRST].includes(error.message)) {
      return reply.status(401).send({ error: error.message });
    }
    console.error("Folder share access error:", error);
    return reply.status(500).send({ error: "Internal server error." });
  }
}
