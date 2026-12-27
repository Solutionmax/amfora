import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { sourceSchema } from "../capio/source";
import { GroupRefusalBodySchema } from "../group/access";
import { scanSchema } from "../scan/schema";
import { FileController } from "./controller";
import { CheckFileSchema, ListFilesSchema, MoveFileSchema, RegisterFileSchema, UpdateFileSchema } from "./dto";

export async function fileRoutes(app: FastifyInstance) {
  const fileController = new FileController();

  const preValidation = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch (err) {
      console.error(err);
      reply.status(401).send({ error: "Invalid or missing token." });
    }
  };

  app.get(
    "/files/presigned-url",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "getPresignedUrl",
        summary: "Get Presigned URL",
        description: "Generates a pre-signed URL for direct upload to S3-compatible storage or local filesystem",
        querystring: z.object({
          filename: z.string().min(1, "The filename is required").describe("The filename of the file"),
          extension: z.string().min(1, "The extension is required").describe("The extension of the file"),
          size: z.coerce.number().int().nonnegative().optional(),
        }),
        response: {
          200: z.object({
            url: z.string().describe("The pre-signed URL"),
            objectName: z.string().describe("The object name of the file"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          500: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    fileController.getPresignedUrl.bind(fileController)
  );

  app.post(
    "/files",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "registerFile",
        summary: "Register File Metadata",
        description: "Registers file metadata in the database",
        body: RegisterFileSchema,
        response: {
          201: z.object({
            file: z.object({
              id: z.string().describe("The file ID"),
              name: z.string().describe("The file name"),
              description: z.string().nullable().describe("The file description"),
              extension: z.string().describe("The file extension"),
              size: z.string().describe("The file size"),
              objectName: z.string().describe("The object name of the file"),
              userId: z.string().describe("The user ID"),
              folderId: z.string().nullable().describe("The folder ID"),
              ...scanSchema,
              ...sourceSchema,
              createdAt: z.date().describe("The file creation date"),
              updatedAt: z.date().describe("The file last update date"),
            }),
            message: z.string().describe("The file registration message"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    fileController.registerFile.bind(fileController)
  );

  app.post(
    "/files/check",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "checkFile",
        summary: "Check File validity",
        description: "Checks if the file meets all requirements",
        body: CheckFileSchema,
        response: {
          201: z.object({
            message: z.string().describe("The file check success message"),
            suggestedName: z.string().optional().describe("The free name, when this one is taken in the folder"),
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
    fileController.checkFile.bind(fileController)
  );

  app.get(
    "/files/download-url",
    {
      schema: {
        tags: ["File"],
        operationId: "getDownloadUrl",
        summary: "Get Download URL",
        description: "Generates a pre-signed URL for downloading a file",
        querystring: z.object({
          objectName: z.string().min(1, "The objectName is required"),
          password: z.string().optional().describe("Share password if required"),
          preview: z.string().optional().describe("Set to 1 when the URL is for a preview, which is not counted"),
        }),
        response: {
          200: z.object({
            url: z.string().describe("The download URL"),
            expiresIn: z.number().describe("The expiration time in seconds"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("No access to the file") }),
          403: GroupRefusalBodySchema.describe(
            "A video or audio preview is refused, or the share is limited to a group"
          ),
          404: z.object({ error: z.string().describe("Error message") }),
          429: z.object({ error: z.string().describe("Too many wrong share passwords") }),
          500: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    fileController.getDownloadUrl.bind(fileController)
  );

  app.get(
    "/embed/:id",
    {
      schema: {
        tags: ["File"],
        operationId: "embedFile",
        summary: "Embed File (Public Access)",
        description:
          "Returns a media file (image/video/audio) for public embedding without authentication. Only works for media files.",
        params: z.object({
          id: z.string().min(1, "File ID is required").describe("The file ID"),
        }),
        response: {
          400: z.object({ error: z.string().describe("Error message") }),
          403: z.object({ error: z.string().describe("Error message - not a media file") }),
          404: z.object({ error: z.string().describe("Error message") }),
          500: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    fileController.embedFile.bind(fileController)
  );

  app.get(
    "/embed/:id/info",
    {
      schema: {
        tags: ["File"],
        operationId: "embedFileInfo",
        summary: "Embed File Info (Public Access)",
        description:
          "Returns the name, size, kind and public lifetime of a media file that can be embedded, without authentication. Answers exactly as the embed route does when the file may not be embedded.",
        params: z.object({
          id: z.string().min(1, "File ID is required").describe("The file ID"),
        }),
        response: {
          200: z.object({
            name: z.string().describe("The file name"),
            size: z.number().describe("The file size in bytes"),
            kind: z.enum(["image", "video", "audio"]).describe("The kind of media"),
            sharedAt: z.string().nullable().describe("When the share that keeps it public was made"),
            expiresAt: z.string().nullable().describe("When it stops being public; null when it never does"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          403: z.object({ error: z.string().describe("Error message - not a media file") }),
          404: z.object({ error: z.string().describe("Error message") }),
          500: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    fileController.embedInfo.bind(fileController)
  );

  app.get(
    "/files/download",
    {
      schema: {
        tags: ["File"],
        operationId: "downloadFile",
        summary: "Download File",
        description: "Downloads a file directly (returns file content)",
        querystring: z.object({
          objectName: z.string().min(1, "The objectName is required"),
          password: z.string().optional().describe("Share password if required"),
          preview: z.string().optional().describe("Set to 1 for link preview fetches, which are not counted"),
        }),
      },
    },
    fileController.downloadFile.bind(fileController)
  );

  app.get(
    "/files",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "listFiles",
        summary: "List Files",
        description: "Lists user files recursively by default, optionally filtered by folder",
        querystring: ListFilesSchema,
        response: {
          200: z.object({
            files: z.array(
              z.object({
                id: z.string().describe("The file ID"),
                name: z.string().describe("The file name"),
                description: z.string().nullable().describe("The file description"),
                extension: z.string().describe("The file extension"),
                size: z.string().describe("The file size"),
                objectName: z.string().describe("The object name of the file"),
                userId: z.string().describe("The user ID"),
                folderId: z.string().nullable().describe("The folder ID"),
                relativePath: z.string().nullable().describe("The relative path (only for recursive listing)"),
                downloads: z.number().describe("How often the file has been downloaded by someone else"),
                ...scanSchema,
                ...sourceSchema,
                createdAt: z.date().describe("The file creation date"),
                updatedAt: z.date().describe("The file last update date"),
              })
            ),
            nextCursor: z
              .string()
              .nullable()
              .optional()
              .describe("Only with a limit: the cursor of the next page, null on the last one"),
          }),
          500: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    fileController.listFiles.bind(fileController)
  );

  app.patch(
    "/files/:id",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "updateFile",
        summary: "Update File Metadata",
        description: "Updates file metadata in the database",
        params: z.object({
          id: z.string().min(1, "The file id is required").describe("The file ID"),
        }),
        body: UpdateFileSchema,
        response: {
          200: z.object({
            file: z.object({
              id: z.string().describe("The file ID"),
              name: z.string().describe("The file name"),
              description: z.string().nullable().describe("The file description"),
              extension: z.string().describe("The file extension"),
              size: z.string().describe("The file size"),
              objectName: z.string().describe("The object name of the file"),
              userId: z.string().describe("The user ID"),
              folderId: z.string().nullable().describe("The folder ID"),
              createdAt: z.date().describe("The file creation date"),
              updatedAt: z.date().describe("The file last update date"),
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
    fileController.updateFile.bind(fileController)
  );

  app.put(
    "/files/:id/move",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "moveFile",
        summary: "Move File",
        description: "Moves a file to a different folder",
        params: z.object({
          id: z.string().min(1, "The file id is required").describe("The file ID"),
        }),
        body: MoveFileSchema,
        response: {
          200: z.object({
            file: z.object({
              id: z.string().describe("The file ID"),
              name: z.string().describe("The file name"),
              description: z.string().nullable().describe("The file description"),
              extension: z.string().describe("The file extension"),
              size: z.string().describe("The file size"),
              objectName: z.string().describe("The object name of the file"),
              userId: z.string().describe("The user ID"),
              folderId: z.string().nullable().describe("The folder ID"),
              createdAt: z.date().describe("The file creation date"),
              updatedAt: z.date().describe("The file last update date"),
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
    fileController.moveFile.bind(fileController)
  );

  app.delete(
    "/files/:id",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "deleteFile",
        summary: "Delete File",
        description: "Deletes a user file",
        params: z.object({
          id: z.string().min(1, "The file id is required").describe("The file ID"),
        }),
        response: {
          200: z.object({
            message: z.string().describe("The file deletion message"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
          500: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    fileController.deleteFile.bind(fileController)
  );

  // Multipart upload routes
  app.post(
    "/files/multipart/create",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "createMultipartUpload",
        summary: "Create Multipart Upload",
        description:
          "Initializes a multipart upload for large files (≥100MB). Returns uploadId for subsequent part uploads.",
        body: z.object({
          filename: z.string().min(1).describe("The filename without extension"),
          extension: z.string().min(1).describe("The file extension"),
          size: z.number().int().nonnegative().optional(),
        }),
        response: {
          200: z.object({
            uploadId: z.string().describe("The upload ID for this multipart upload"),
            objectName: z.string().describe("The object name in storage"),
            message: z.string().describe("Success message"),
          }),
          400: z.object({ error: z.string() }),
          401: z.object({ error: z.string() }),
          500: z.object({ error: z.string() }),
        },
      },
    },
    fileController.createMultipartUpload.bind(fileController)
  );

  app.get(
    "/files/multipart/part-url",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "getMultipartPartUrl",
        summary: "Get Presigned URL for Part",
        description: "Gets a presigned URL for uploading a specific part of a multipart upload",
        querystring: z.object({
          uploadId: z.string().min(1).describe("The multipart upload ID"),
          objectName: z.string().min(1).describe("The object name"),
          partNumber: z.string().min(1).describe("The part number (1-10000)"),
        }),
        response: {
          200: z.object({
            url: z.string().describe("The presigned URL for uploading this part"),
          }),
          400: z.object({ error: z.string() }),
          401: z.object({ error: z.string() }),
          500: z.object({ error: z.string() }),
        },
      },
    },
    fileController.getMultipartPartUrl.bind(fileController)
  );

  app.post(
    "/files/multipart/complete",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "completeMultipartUpload",
        summary: "Complete Multipart Upload",
        description: "Completes a multipart upload by combining all uploaded parts",
        body: z.object({
          uploadId: z.string().min(1).describe("The multipart upload ID"),
          objectName: z.string().min(1).describe("The object name"),
          parts: z
            .array(
              z.object({
                PartNumber: z.number().min(1).max(10000).describe("The part number"),
                ETag: z.string().min(1).describe("The ETag returned from uploading the part"),
              })
            )
            .min(1, "At least one part is required")
            .describe("Array of uploaded parts"),
        }),
        response: {
          200: z.object({
            message: z.string().describe("Success message"),
            objectName: z.string().describe("The completed object name"),
          }),
          400: z.object({ error: z.string() }),
          401: z.object({ error: z.string() }),
          500: z.object({ error: z.string() }),
        },
      },
    },
    fileController.completeMultipartUpload.bind(fileController)
  );

  app.post(
    "/files/multipart/abort",
    {
      preValidation,
      schema: {
        tags: ["File"],
        operationId: "abortMultipartUpload",
        summary: "Abort Multipart Upload",
        description: "Aborts a multipart upload and cleans up all uploaded parts",
        body: z.object({
          uploadId: z.string().min(1).describe("The multipart upload ID"),
          objectName: z.string().min(1).describe("The object name"),
        }),
        response: {
          200: z.object({
            message: z.string().describe("Success message"),
          }),
          400: z.object({ error: z.string() }),
          401: z.object({ error: z.string() }),
          500: z.object({ error: z.string() }),
        },
      },
    },
    fileController.abortMultipartUpload.bind(fileController)
  );
}
