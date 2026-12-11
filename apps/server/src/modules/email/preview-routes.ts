import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { createAdminGuard } from "../../shared/admin-guard";
import { prisma } from "../../shared/prisma";
import { mailPreview, MailPreviewSchema, type MailPreviewInput } from "./preview";

const errorBody = z.object({ error: z.string() });

/** The mail preview of the Customization page: the real template, the stored brand and the unsaved draft. */
export async function mailPreviewRoutes(app: FastifyInstance) {
  app.post(
    "/app/mail-preview",
    {
      preValidation: createAdminGuard(),
      schema: {
        tags: ["App"],
        operationId: "previewMail",
        summary: "A sample share mail with the current brand (administrators)",
        description: "Renders the mail template with the stored brand, overridden by the unsaved values sent along.",
        body: MailPreviewSchema,
        response: {
          200: z.object({ subject: z.string(), html: z.string() }),
          400: errorBody,
          401: errorBody,
          403: errorBody,
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { userId } = request.user as { userId: string };
      const admin = await prisma.user.findUnique({
        where: { id: userId },
        select: { firstName: true, lastName: true },
      });
      const sender = `${admin?.firstName ?? ""} ${admin?.lastName ?? ""}`.trim() || "Someone";
      try {
        return reply.send(await mailPreview((request.body ?? {}) as MailPreviewInput, sender));
      } catch (error) {
        console.error("Mail preview:", error);
        return reply.status(400).send({ error: "The preview could not be made" });
      }
    }
  );
}
