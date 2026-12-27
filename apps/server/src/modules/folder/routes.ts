import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { GroupRefusalBodySchema } from "../group/access";
import { FolderController } from "./controller";
import {
  CheckFolderSchema,
  ListFoldersSchema,
  MoveFolderSchema,
  RegisterFolderSchema,
  UpdateFolderSchema,
} from "./dto";
import { FolderShareController } from "./share-controller";

export async function folderRoutes(app: FastifyInstance) {
  const folderController = new FolderController();
  const folderShareController = new FolderShareController();

  const preValidation = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch (err) {
      console.error(err);
      reply.status(401).send({ error: "Invalid or missing token." });
    }
  };

  const publicFolderShareParams = z.object({
    shareId: z.string().min(1),
    folderId: z.string().min(1),
  });

  app.get(
    "/shares/:shareId/folders/:folderId/contents",
    {
      schema: {
        tags: ["Share"],
        operationId: "getSharedFolderContents",
        params: publicFolderShareParams,
        response: {
          200: z.object({
            folder: z.object({
              id: z.string(),
              name: z.string(),
              description: z.string().nullable(),
              parentId: z.string().nullable(),
              createdAt: z.date(),
              updatedAt: z.date(),
            }),
            folders: z.array(z.any()),
            files: z.array(z.any()),
          }),
          401: z.object({ error: z.string() }),
          403: GroupRefusalBodySchema,
          404: z.object({ error: z.string() }),
          410: z.object({ error: z.string() }),
          429: z.object({ error: z.string() }).describe("Too many wrong passwords"),
        },
      },
    },
    folderShareController.getFolderContents.bind(folderShareController)
  );

  app.get(
    "/shares/:shareId/folders/:folderId/download",
    {
      schema: {
        tags: ["Share"],
        operationId: "downloadSharedFolder",
        params: publicFolderShareParams,
        response: {
          200: z.object({
            files: z.array(z.any()),
            expiresIn: z.number(),
            unavailable: z.number().describe("Files left out because the virus scan blocks them"),
          }),
          401: z.object({ error: z.string() }),
          403: GroupRefusalBodySchema,
          404: z.object({ error: z.string() }),
          410: z.object({ error: z.string() }),
          429: z.object({ error: z.string() }).describe("Too many wrong passwords"),
        },
      },
    },
    folderShareController.downloadFolder.bind(folderShareController)
  );

  app.post(
    "/folders",
    {
      preValidation,
      schema: {
        tags: ["Folder"],
        operationId: "registerFolder",
        summary: "Register Folder Metadata",
        description: "Registers folder metadata in the database",
        body: RegisterFolderSchema,
        response: {
          201: z.object({
            folder: z.object({
              id: z.string().describe("The folder ID"),
              name: z.string().describe("The folder name"),
              description: z.string().nullable().describe("The folder description"),
              parentId: z.string().nullable().describe("The parent folder ID"),
              userId: z.string().describe("The user ID"),
              createdAt: z.date().describe("The folder creation date"),
              updatedAt: z.date().describe("The folder last update date"),
              totalSize: z.string().optional().describe("The total size of the folder"),
              _count: z
                .object({
                  files: z.number().describe("Number of files in folder"),
                  children: z.number().describe("Number of subfolders"),
                })
                .optional()
                .describe("Count statistics"),
            }),
            message: z.string().describe("The folder registration message"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    folderController.registerFolder.bind(folderController)
  );

  app.post(
    "/folders/check",
    {
      preValidation,
      schema: {
        tags: ["Folder"],
        operationId: "checkFolder",
        summary: "Check Folder validity",
        description: "Checks if the folder meets all requirements",
        body: CheckFolderSchema,
        response: {
          201: z.object({
            message: z.string().describe("The folder check success message"),
          }),
          400: z.object({
            error: z.string().describe("Error message"),
            code: z.string().optional().describe("Error code"),
            details: z.string().optional().describe("Error details"),
          }),
          401: z.object({
            error: z.string().describe("Error message"),
            code: z.string().optional().describe("Error code"),
          }),
        },
      },
    },
    folderController.checkFolder.bind(folderController)
  );

  app.get(
    "/folders",
    {
      preValidation,
      schema: {
        tags: ["Folder"],
        operationId: "listFolders",
        summary: "List Folders",
        description: "Lists user folders recursively by default, optionally filtered by folder",
        querystring: ListFoldersSchema,
        response: {
          200: z.object({
            folders: z.array(
              z.object({
                id: z.string().describe("The folder ID"),
                name: z.string().describe("The folder name"),
                description: z.string().nullable().describe("The folder description"),
                parentId: z.string().nullable().describe("The parent folder ID"),
                userId: z.string().describe("The user ID"),
                createdAt: z.date().describe("The folder creation date"),
                updatedAt: z.date().describe("The folder last update date"),
                totalSize: z.string().optional().describe("The total size of the folder"),
                _count: z
                  .object({
                    files: z.number().describe("Number of files in folder"),
                    children: z.number().describe("Number of subfolders"),
                  })
                  .optional()
                  .describe("Count statistics"),
              })
            ),
          }),
          500: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    folderController.listFolders.bind(folderController)
  );

  app.patch(
    "/folders/:id",
    {
      preValidation,
      schema: {
        tags: ["Folder"],
        operationId: "updateFolder",
        summary: "Update Folder Metadata",
        description: "Updates folder metadata in the database",
        params: z.object({
          id: z.string().min(1, "The folder id is required").describe("The folder ID"),
        }),
        body: UpdateFolderSchema,
        response: {
          200: z.object({
            folder: z.object({
              id: z.string().describe("The folder ID"),
              name: z.string().describe("The folder name"),
              description: z.string().nullable().describe("The folder description"),
              parentId: z.string().nullable().describe("The parent folder ID"),
              userId: z.string().describe("The user ID"),
              createdAt: z.date().describe("The folder creation date"),
              updatedAt: z.date().describe("The folder last update date"),
              totalSize: z.string().optional().describe("The total size of the folder"),
              _count: z
                .object({
                  files: z.number().describe("Number of files in folder"),
                  children: z.number().describe("Number of subfolders"),
                })
                .optional()
                .describe("Count statistics"),
            }),
            message: z.string().describe("Success message"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          403: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    folderController.updateFolder.bind(folderController)
  );

  app.put(
    "/folders/:id/move",
    {
      preValidation,
      schema: {
        tags: ["Folder"],
        operationId: "moveFolder",
        summary: "Move Folder",
        description: "Moves a folder to a different parent folder",
        params: z.object({
          id: z.string().min(1, "The folder id is required").describe("The folder ID"),
        }),
        body: MoveFolderSchema,
        response: {
          200: z.object({
            folder: z.object({
              id: z.string().describe("The folder ID"),
              name: z.string().describe("The folder name"),
              description: z.string().nullable().describe("The folder description"),
              parentId: z.string().nullable().describe("The parent folder ID"),
              userId: z.string().describe("The user ID"),
              createdAt: z.date().describe("The folder creation date"),
              updatedAt: z.date().describe("The folder last update date"),
              totalSize: z.string().optional().describe("The total size of the folder"),
              _count: z
                .object({
                  files: z.number().describe("Number of files in folder"),
                  children: z.number().describe("Number of subfolders"),
                })
                .optional()
                .describe("Count statistics"),
            }),
            message: z.string().describe("Success message"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          403: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    folderController.moveFolder.bind(folderController)
  );

  app.delete(
    "/folders/:id",
    {
      preValidation,
      schema: {
        tags: ["Folder"],
        operationId: "deleteFolder",
        summary: "Delete Folder",
        description: "Deletes a folder and all its contents",
        params: z.object({
          id: z.string().min(1, "The folder id is required").describe("The folder ID"),
        }),
        response: {
          200: z.object({
            message: z.string().describe("The folder deletion message"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
          500: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    folderController.deleteFolder.bind(folderController)
  );
}
