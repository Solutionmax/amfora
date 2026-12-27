import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { sharePasswordRateLimit } from "../../config/rate-limit.config";
import { GroupRefusalBodySchema } from "../group/access";
import { ShareController } from "./controller";
import {
  CreateShareAliasSchema,
  CreateShareSchema,
  ShareAliasResponseSchema,
  ShareResponseSchema,
  UpdateShareItemsSchema,
  UpdateSharePasswordSchema,
  UpdateShareRecipientsSchema,
  UpdateShareSchema,
  VisitorShareSchema,
} from "./dto";

export async function shareRoutes(app: FastifyInstance) {
  const shareController = new ShareController();

  const preValidation = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch (err) {
      console.error(err);
      reply.status(401).send({ error: "Invalid or missing token." });
    }
  };

  app.post(
    "/shares",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "createShare",
        summary: "Create a new share",
        description: "Create a new share with files and/or folders",
        body: CreateShareSchema,
        response: {
          201: z.object({
            share: ShareResponseSchema,
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    shareController.createShare.bind(shareController)
  );

  app.get(
    "/shares/me",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "listUserShares",
        summary: "List all shares created by the authenticated user",
        description: "List all shares created by the authenticated user",
        response: {
          200: z.object({
            shares: z.array(ShareResponseSchema),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    shareController.listUserShares.bind(shareController)
  );

  app.get(
    "/shares/:shareId",
    {
      config: sharePasswordRateLimit,
      schema: {
        tags: ["Share"],
        operationId: "getShare",
        summary: "Get a share by ID",
        description: "Get a share by ID",
        params: z.object({
          shareId: z.string().describe("The share ID"),
        }),
        response: {
          200: z.object({
            share: z
              .union([ShareResponseSchema, VisitorShareSchema])
              .describe("The whole share for its maker; for anybody else without recipients and account ids"),
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          403: GroupRefusalBodySchema.describe("The view limit is reached, or the share is limited to a group"),
          404: z.object({ error: z.string().describe("Error message") }),
          410: z.object({ error: z.string().describe("The share has expired") }),
        },
      },
    },
    shareController.getShare.bind(shareController)
  );

  app.put(
    "/shares",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "updateShare",
        summary: "Update a share",
        description: "Update a share",
        body: UpdateShareSchema,
        response: {
          200: z.object({
            share: ShareResponseSchema,
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    shareController.updateShare.bind(shareController)
  );

  app.delete(
    "/shares/:id",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "deleteShare",
        summary: "Delete a share",
        description: "Delete a share",
        params: z.object({
          id: z.string().describe("The share ID"),
        }),
        response: {
          200: z.object({
            share: ShareResponseSchema,
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    shareController.deleteShare.bind(shareController)
  );

  app.patch(
    "/shares/:shareId/password",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "updateSharePassword",
        summary: "Update share password",
        params: z.object({
          shareId: z.string(),
        }),
        body: UpdateSharePasswordSchema,
        response: {
          200: z.object({
            share: ShareResponseSchema,
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    shareController.updatePassword.bind(shareController)
  );

  app.post(
    "/shares/:shareId/items",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "addItems",
        summary: "Add files and/or folders to share",
        params: z.object({
          shareId: z.string().describe("The share ID"),
        }),
        body: UpdateShareItemsSchema,
        response: {
          200: z.object({
            share: ShareResponseSchema,
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    shareController.addItems.bind(shareController)
  );

  app.delete(
    "/shares/:shareId/items",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "removeItems",
        summary: "Remove files and/or folders from share",
        params: z.object({
          shareId: z.string().describe("The share ID"),
        }),
        body: UpdateShareItemsSchema,
        response: {
          200: z.object({
            share: ShareResponseSchema,
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    shareController.removeItems.bind(shareController)
  );

  app.post(
    "/shares/:shareId/recipients",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "addRecipients",
        summary: "Add recipients to a share",
        params: z.object({
          shareId: z.string().describe("The share ID"),
        }),
        body: UpdateShareRecipientsSchema,
        response: {
          200: z.object({
            share: ShareResponseSchema,
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    shareController.addRecipients.bind(shareController)
  );

  app.delete(
    "/shares/:shareId/recipients",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "removeRecipients",
        summary: "Remove recipients from a share",
        description: "Remove recipients from a share",
        params: z.object({
          shareId: z.string().describe("The share ID"),
        }),
        body: UpdateShareRecipientsSchema,
        response: {
          200: z.object({
            share: ShareResponseSchema,
          }),
          400: z.object({ error: z.string().describe("Error message") }),
          401: z.object({ error: z.string().describe("Error message") }),
          404: z.object({ error: z.string().describe("Error message") }),
        },
      },
    },
    shareController.removeRecipients.bind(shareController)
  );

  app.post(
    "/shares/:shareId/alias",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "createShareAlias",
        summary: "Create or update share alias",
        params: z.object({
          shareId: z.string().describe("The share ID"),
        }),
        body: CreateShareAliasSchema.pick({ alias: true }),
        response: {
          200: z.object({
            alias: ShareAliasResponseSchema,
          }),
          400: z.object({ error: z.string() }),
          401: z.object({ error: z.string() }),
          404: z.object({ error: z.string() }),
        },
      },
    },
    shareController.createOrUpdateAlias.bind(shareController)
  );

  app.get(
    "/shares/alias/:alias",
    {
      config: sharePasswordRateLimit,
      schema: {
        tags: ["Share"],
        operationId: "getShareByAlias",
        summary: "Get share by alias",
        params: z.object({
          alias: z.string().describe("The share alias"),
        }),
        response: {
          200: z.object({
            share: VisitorShareSchema,
          }),
          400: z.object({ error: z.string() }).describe("A password is needed, or it is wrong"),
          403: GroupRefusalBodySchema.describe("The view limit is reached, or the share is limited to a group"),
          404: z.object({ error: z.string() }),
          410: z.object({ error: z.string() }).describe("The share has expired"),
        },
      },
    },
    shareController.getShareByAlias.bind(shareController)
  );

  app.post(
    "/shares/:shareId/notify",
    {
      preValidation,
      schema: {
        tags: ["Share"],
        operationId: "notifyRecipients",
        summary: "Send email notification to share recipients",
        description:
          "Send the share link by email to the recipients in `emails`, or to all recipients when it is left out. The answer names who did not get the mail; when no mail went out it is an error.",
        params: z.object({
          shareId: z.string().describe("The share ID"),
        }),
        body: z.object({
          shareLink: z.string().url().optional().describe("Ignored: the link is built from the share"),
          emails: UpdateShareRecipientsSchema.shape.emails
            .min(1)
            .optional()
            .describe("Recipients of this share to mail. Left out: all of them."),
        }),
        response: {
          200: z.object({
            message: z.string().describe("Success message"),
            notifiedRecipients: z.array(z.string()).describe("List of notified email addresses"),
            failedRecipients: z.array(z.string()).describe("Addresses that did not get the mail"),
          }),
          400: z.object({ error: z.string() }),
          401: z.object({ error: z.string() }),
          404: z.object({ error: z.string() }),
          502: z.object({ error: z.string() }).describe("The mail server took none of the mails"),
        },
      },
    },
    shareController.notifyRecipients.bind(shareController)
  );

  app.get(
    "/shares/alias/:alias/metadata",
    {
      config: sharePasswordRateLimit,
      schema: {
        tags: ["Share"],
        operationId: "getShareMetadataByAlias",
        summary: "Get share metadata by alias for Open Graph",
        description: "Get lightweight metadata for a share by alias, used for social media previews",
        params: z.object({
          alias: z.string().describe("The share alias"),
        }),
        response: {
          200: z.object({
            name: z.string().nullable(),
            description: z.string().nullable(),
            totalFiles: z.number(),
            totalFolders: z.number(),
            hasPassword: z.boolean(),
            isExpired: z.boolean(),
            isMaxViewsReached: z.boolean(),
            groupOnly: z.boolean().describe("The share is limited to a group: nothing of it is shown"),
          }),
          404: z.object({ error: z.string() }),
        },
      },
    },
    shareController.getShareMetadataByAlias.bind(shareController)
  );
}
