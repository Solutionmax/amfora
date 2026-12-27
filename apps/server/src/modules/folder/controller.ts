import type { Prisma } from "@prisma/client";
import { FastifyReply, FastifyRequest } from "fastify";

import { env } from "../../env";
import { assertName, nameProblem } from "../../shared/item-name";
import { prisma } from "../../shared/prisma";
import { RefusedError } from "../../shared/refused";
import { liveFolderCounts, liveFolderOf, notDeleted } from "../../shared/trash";
import { generateUniqueFolderName, MOVE_TRANSACTION } from "../../utils/file-name-generator";
import { ConfigService } from "../config/service";
import { isObjectRegistered } from "../file/object-name";
import { moveFolderToTrash } from "../trash/service";
import {
  CheckFolderSchema,
  ListFoldersSchema,
  MoveFolderSchema,
  RegisterFolderSchema,
  UpdateFolderSchema,
} from "./dto";
import { FolderService } from "./service";
import { isFolderIncludedInShare as isWithin } from "./share-access";

const INTO_ITSELF = "Cannot move a folder into itself or its subfolders";

export class FolderController {
  private folderService = new FolderService();
  private configService = new ConfigService();

  async registerFolder(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const input = RegisterFolderSchema.parse(request.body);
      assertName(input.name);

      if (input.parentId && !(await liveFolderOf(userId, input.parentId))) {
        return reply.status(400).send({ error: "Parent folder not found or access denied" });
      }

      if (await isObjectRegistered(input.objectName)) {
        return reply.status(400).send({ error: "That object name cannot be used." });
      }

      // Check for duplicates and auto-rename if necessary
      const uniqueName = await generateUniqueFolderName(input.name, userId, input.parentId);

      const folderRecord = await prisma.folder.create({
        data: {
          name: uniqueName,
          description: input.description,
          objectName: input.objectName,
          parentId: input.parentId,
          userId,
        },
        include: {
          _count: liveFolderCounts,
        },
      });

      const totalSize = await this.folderService.calculateFolderSize(folderRecord.id, userId);

      const folderResponse = {
        id: folderRecord.id,
        name: folderRecord.name,
        description: folderRecord.description,
        objectName: folderRecord.objectName,
        parentId: folderRecord.parentId,
        userId: folderRecord.userId,
        createdAt: folderRecord.createdAt,
        updatedAt: folderRecord.updatedAt,
        totalSize: totalSize.toString(),
        _count: folderRecord._count,
      };

      return reply.status(201).send({
        folder: folderResponse,
        message: "Folder registered successfully.",
      });
    } catch (error: any) {
      console.error("Error in registerFolder:", error);
      return reply.status(400).send({ error: error.message });
    }
  }

  async checkFolder(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({
          error: "Unauthorized: a valid token is required to access this resource.",
          code: "unauthorized",
        });
      }

      const input = CheckFolderSchema.parse(request.body);

      const problem = nameProblem(input.name);
      if (problem) return reply.status(400).send({ code: "invalidName", error: problem });

      const existingFolder = await prisma.folder.findFirst({
        where: {
          name: input.name,
          parentId: input.parentId || null,
          userId,
          ...notDeleted,
        },
      });

      if (existingFolder) {
        return reply.status(400).send({
          error: "A folder with this name already exists in this location",
          code: "duplicateFolderName",
        });
      }

      return reply.status(201).send({
        message: "Folder checks succeeded.",
      });
    } catch (error: any) {
      console.error("Error in checkFolder:", error);
      return reply.status(400).send({ error: error.message });
    }
  }

  async listFolders(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const input = ListFoldersSchema.parse(request.query);
      const { parentId, recursive: recursiveStr } = input;
      const recursive = recursiveStr === "false" ? false : true;

      const targetParentId = parentId === "null" || !parentId ? null : parentId;

      let folders: any[];

      if (recursive) {
        folders = await prisma.folder.findMany({
          where: { userId, ...notDeleted },
          include: { _count: liveFolderCounts },
          orderBy: [{ name: "asc" }],
        });
        if (targetParentId) {
          const parents = new Map(folders.map((folder) => [folder.id, folder.parentId]));
          const top = new Set([targetParentId]);
          folders = folders.filter((folder) => folder.id !== targetParentId && isWithin(folder.id, top, parents));
        }
      } else {
        // Get only direct children of specified parent
        folders = await prisma.folder.findMany({
          where: {
            userId,
            parentId: targetParentId,
            ...notDeleted,
          },
          include: { _count: liveFolderCounts },
          orderBy: [{ name: "asc" }],
        });
      }

      const foldersResponse = await Promise.all(
        folders.map(async (folder) => {
          const totalSize = await this.folderService.calculateFolderSize(folder.id, userId);
          return {
            id: folder.id,
            name: folder.name,
            description: folder.description,
            objectName: folder.objectName,
            parentId: folder.parentId,
            userId: folder.userId,
            createdAt: folder.createdAt,
            updatedAt: folder.updatedAt,
            totalSize: totalSize.toString(),
            _count: folder._count,
          };
        })
      );

      return reply.send({ folders: foldersResponse });
    } catch (error: any) {
      console.error("Error in listFolders:", error);
      return reply.status(500).send({ error: error.message });
    }
  }

  async updateFolder(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const { id } = request.params as { id: string };
      const userId = (request as any).user?.userId;

      if (!userId) {
        return reply.status(401).send({
          error: "Unauthorized: a valid token is required to access this resource.",
        });
      }

      const updateData = UpdateFolderSchema.parse(request.body);

      const folderRecord = await prisma.folder.findFirst({ where: { id, ...notDeleted } });

      if (!folderRecord) {
        return reply.status(404).send({ error: "Folder not found." });
      }

      if (folderRecord.userId !== userId) {
        return reply.status(403).send({ error: "Access denied." });
      }

      // If renaming the folder, check for duplicates and auto-rename if necessary
      if (updateData.name !== undefined && updateData.name !== folderRecord.name) {
        assertName(updateData.name);
        const uniqueName = await generateUniqueFolderName(updateData.name, userId, folderRecord.parentId, id);
        updateData.name = uniqueName;
      }

      const updatedFolder = await prisma.folder.update({
        where: { id },
        data: updateData,
        include: {
          _count: liveFolderCounts,
        },
      });

      const totalSize = await this.folderService.calculateFolderSize(updatedFolder.id, userId);

      const folderResponse = {
        id: updatedFolder.id,
        name: updatedFolder.name,
        description: updatedFolder.description,
        objectName: updatedFolder.objectName,
        parentId: updatedFolder.parentId,
        userId: updatedFolder.userId,
        createdAt: updatedFolder.createdAt,
        updatedAt: updatedFolder.updatedAt,
        totalSize: totalSize.toString(),
        _count: updatedFolder._count,
      };

      return reply.send({
        folder: folderResponse,
        message: "Folder updated successfully.",
      });
    } catch (error: any) {
      console.error("Error in updateFolder:", error);
      return reply.status(400).send({ error: error.message });
    }
  }

  async moveFolder(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;

      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { id } = request.params as { id: string };
      const body = request.body as any;

      const input = {
        parentId: body.parentId === undefined ? null : body.parentId,
      };

      const validatedInput = MoveFolderSchema.parse(input);

      const existingFolder = await prisma.folder.findFirst({
        where: { id, userId, ...notDeleted },
      });

      if (!existingFolder) {
        return reply.status(404).send({ error: "Folder not found." });
      }

      if (validatedInput.parentId) {
        if (!(await liveFolderOf(userId, validatedInput.parentId))) {
          return reply.status(400).send({ error: "Parent folder not found or access denied" });
        }

        if (await this.isDescendantOf(validatedInput.parentId, id, userId)) {
          return reply.status(400).send({ error: INTO_ITSELF });
        }
      }

      const { parentId } = validatedInput;
      const updatedFolder = await prisma.$transaction(async (tx) => {
        // A write first: two moves at the same time then wait for each other, and see each other's names.
        const { name } = await tx.folder.update({ where: { id }, data: { parentId } });
        if (parentId && (await this.isDescendantOf(parentId, id, userId, tx))) throw new RefusedError(INTO_ITSELF);
        return tx.folder.update({
          where: { id },
          data: { name: await generateUniqueFolderName(name, userId, parentId, id, tx) },
          include: {
            _count: liveFolderCounts,
          },
        });
      }, MOVE_TRANSACTION);

      const totalSize = await this.folderService.calculateFolderSize(updatedFolder.id, userId);

      const folderResponse = {
        id: updatedFolder.id,
        name: updatedFolder.name,
        description: updatedFolder.description,
        objectName: updatedFolder.objectName,
        parentId: updatedFolder.parentId,
        userId: updatedFolder.userId,
        createdAt: updatedFolder.createdAt,
        updatedAt: updatedFolder.updatedAt,
        totalSize: totalSize.toString(),
        _count: updatedFolder._count,
      };

      return reply.send({
        folder: folderResponse,
        message: "Folder moved successfully.",
      });
    } catch (error: any) {
      console.error("Error in moveFolder:", error);
      const statusCode = error.message === "Folder not found" ? 404 : 400;
      return reply.status(statusCode).send({ error: error.message });
    }
  }

  async deleteFolder(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const { id } = request.params as { id: string };
      if (!id) {
        return reply.status(400).send({ error: "The 'id' parameter is required." });
      }

      const folderRecord = await prisma.folder.findFirst({ where: { id, ...notDeleted } });
      if (!folderRecord) {
        return reply.status(404).send({ error: "Folder not found." });
      }

      const userId = (request as any).user?.userId;
      if (folderRecord.userId !== userId) {
        return reply.status(403).send({ error: "Access denied." });
      }

      // To the trash, with everything in it; storage is only touched when it is deleted for good.
      await moveFolderToTrash(id, userId, new Date());

      return reply.send({ message: "Folder deleted successfully." });
    } catch (error) {
      console.error("Error in deleteFolder:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  private async isDescendantOf(
    potentialDescendantId: string,
    ancestorId: string,
    userId: string,
    db: Prisma.TransactionClient = prisma
  ): Promise<boolean> {
    let currentId: string | null = potentialDescendantId;

    while (currentId) {
      if (currentId === ancestorId) {
        return true;
      }

      const folder: { parentId: string | null } | null = await db.folder.findFirst({
        where: { id: currentId, userId },
      });

      if (!folder) break;
      currentId = folder.parentId;
    }

    return false;
  }
}
