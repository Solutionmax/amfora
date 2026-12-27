import { FastifyReply, FastifyRequest } from "fastify";

import { ConfigService } from "../config/service";

const configService = new ConfigService();

/** For every route that sets a new password: the length, by the setting as it is now. */
export async function validatePasswordMiddleware(request: FastifyRequest, reply: FastifyReply) {
  const password = (request.body as { password?: unknown } | null | undefined)?.password;
  // Nothing there, or no text: the schema of the route has the answer.
  if (typeof password !== "string" || !password) return;

  const minLength = Number(await configService.getValue("passwordMinLength"));

  if (password.length < minLength) {
    return reply.status(400).send({
      error: `Password must be at least ${minLength} characters long`,
    });
  }
}
