import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { prisma } from "../../shared/prisma";
import { notDeleted } from "../../shared/trash";
import { CAPIO } from "../api-key/client";
import { isApiKeyRequest } from "./caller";
import { capioOverview, capioStatus, MAX_CAPTURES } from "./service";

const ErrorSchema = z.object({ error: z.string() });

const CaptureLinkSchema = z.object({
  shareId: z.string(),
  alias: z.string().nullable(),
  createdAt: z.date(),
  expiration: z.date().nullable(),
  views: z.number(),
  hasPassword: z.boolean(),
});

const CaptureSchema = z.object({
  id: z.string(),
  name: z.string(),
  extension: z.string(),
  size: z.string().describe("Bytes"),
  objectName: z.string(),
  createdAt: z.date(),
  sourceLabel: z.string().nullable().describe("The name of the key the capture came with"),
  keepAfterLink: z.boolean(),
  folderId: z.string().nullable(),
  link: CaptureLinkSchema.nullable().describe("The newest share the capture is in"),
});

const CapioKeySchema = z.object({
  id: z.string(),
  name: z.string(),
  prefix: z.string(),
  scope: z.string(),
  version: z.string().nullable(),
  platform: z.string().nullable(),
  device: z.string().nullable(),
  clientSeenAt: z.date().nullable(),
  lastUsedAt: z.date().nullable(),
});

/**
 * The Capio page and menu item, and the owner's switch to keep a capture after its link ends.
 * For a signed-in browser only: no key scope reaches /capio, and the switch is closed to keys
 * (see NEVER_ROUTES), so the app that deletes captures cannot undo the owner's choice.
 */
export async function capioRoutes(app: FastifyInstance) {
  const preValidation = async (request: FastifyRequest, reply: FastifyReply) => {
    if (isApiKeyRequest(request)) return reply.status(403).send({ error: "Not available with an API key." });
    try {
      await request.jwtVerify();
    } catch {
      return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
    }
  };

  const userIdOf = (request: FastifyRequest) => (request.user as { userId: string }).userId;

  app.get(
    "/capio/status",
    {
      preValidation,
      schema: {
        tags: ["Capio"],
        operationId: "getCapioStatus",
        summary: "Capio Status",
        description:
          "Whether Capio is connected (a key recognised as Capio, or captures from it) and how many captures there are.",
        response: {
          200: z.object({ connected: z.boolean(), captures: z.number() }),
          401: ErrorSchema,
          403: ErrorSchema,
        },
      },
    },
    async (request, reply) => reply.send(await capioStatus(userIdOf(request)))
  );

  app.get(
    "/capio",
    {
      preValidation,
      schema: {
        tags: ["Capio"],
        operationId: "getCapio",
        summary: "Capio Overview",
        description: `Keys recognised as Capio, the newest captures (at most ${MAX_CAPTURES}) with their link, and totals.`,
        querystring: z.object({ limit: z.coerce.number().int().min(1).max(MAX_CAPTURES).optional() }),
        response: {
          200: z.object({
            keys: z.array(CapioKeySchema),
            captures: z.array(CaptureSchema),
            totals: z.object({
              count: z.number(),
              bytes: z.string().describe("Bytes"),
              openLinks: z.number().describe("Links from Capio that are still open"),
            }),
          }),
          401: ErrorSchema,
          403: ErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { limit } = request.query as { limit?: number };
      return reply.send(await capioOverview(userIdOf(request), limit));
    }
  );

  app.put(
    "/files/:id/keep",
    {
      preValidation,
      schema: {
        tags: ["Capio"],
        operationId: "keepFileAfterLink",
        summary: "Keep After the Link Ends",
        description:
          "Keeps a file from Capio after its link ends: Capio is told the file is deleted, and it stays. Only for the owner in a browser.",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({ keep: z.boolean() }),
        response: {
          200: z.object({ file: z.object({ id: z.string(), keepAfterLink: z.boolean() }) }),
          400: ErrorSchema,
          401: ErrorSchema,
          403: ErrorSchema,
          404: ErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { keep } = request.body as { keep: boolean };
      const file = await prisma.file.findFirst({
        where: { id, userId: userIdOf(request), ...notDeleted },
        select: { id: true, source: true },
      });
      if (!file) return reply.status(404).send({ error: "File not found." });
      if (file.source !== CAPIO)
        return reply.status(400).send({ error: "Only a file from Capio can be kept this way." });

      const updated = await prisma.file.update({
        where: { id },
        data: { keepAfterLink: keep },
        select: { id: true, keepAfterLink: true },
      });
      return reply.send({ file: updated });
    }
  );
}
