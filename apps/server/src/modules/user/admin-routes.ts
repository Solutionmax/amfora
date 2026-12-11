import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { createAdminGuard } from "../../shared/admin-guard";
import { ErrorWithCodeSchema, UserIdParamsSchema, UserOverviewSchema } from "./admin-dto";
import { AdminUserError, sendResetLink, userOverview } from "./admin-view";

const RESET_LINKS_PER_MINUTE = 5;

function fail(reply: FastifyReply, error: unknown) {
  if (error instanceof AdminUserError)
    return reply.status(error.status).send({ error: error.message, code: error.code });
  console.error("Admin user route:", error);
  return reply.status(500).send({ error: "Internal server error" });
}

/** The parts of the user page an administrator needs beyond the list: one overview and the reset mail. */
export async function adminUserRoutes(app: FastifyInstance) {
  const adminOnly = createAdminGuard();

  app.get(
    "/users/:id/overview",
    {
      preValidation: adminOnly,
      schema: {
        tags: ["User"],
        operationId: "getUserOverview",
        summary: "One user at a glance (administrators)",
        description: "Storage, counts, sign in methods and groups of one user. Never a secret or a key.",
        params: UserIdParamsSchema,
        response: {
          200: UserOverviewSchema,
          401: ErrorWithCodeSchema,
          403: ErrorWithCodeSchema,
          404: ErrorWithCodeSchema,
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { id } = request.params as z.infer<typeof UserIdParamsSchema>;
      try {
        const overview = await userOverview(id);
        if (!overview) return reply.status(404).send({ error: "User not found", code: "USER_NOT_FOUND" });
        return reply.send(overview);
      } catch (error) {
        return fail(reply, error);
      }
    }
  );

  app.post(
    "/users/:id/reset-link",
    {
      config: { rateLimit: { max: RESET_LINKS_PER_MINUTE, timeWindow: "1 minute" } },
      preValidation: adminOnly,
      schema: {
        tags: ["User"],
        operationId: "sendUserResetLink",
        summary: "Send a password reset link (administrators)",
        description: "Mails the user the same reset link as Forgot password. The link itself is never returned.",
        params: UserIdParamsSchema,
        response: {
          200: z.object({ success: z.boolean() }),
          401: ErrorWithCodeSchema,
          403: ErrorWithCodeSchema,
          404: ErrorWithCodeSchema,
          409: ErrorWithCodeSchema,
          502: ErrorWithCodeSchema,
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { id } = request.params as z.infer<typeof UserIdParamsSchema>;
      try {
        await sendResetLink(id);
        return reply.send({ success: true });
      } catch (error) {
        return fail(reply, error);
      }
    }
  );
}
