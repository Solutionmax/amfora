import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";

/** An account as an earlier version stored it: whatever length of password, whatever way to sign in. */
export async function createAccount(
  id: string,
  data: Record<string, unknown> = {},
  pass: string | null = `${id}-pass`
) {
  const { prisma } = await import("../src/shared/prisma");
  return prisma.user.create({
    data: {
      id,
      firstName: id,
      lastName: "Test",
      username: id,
      email: `${id}@example.test`,
      password: pass === null ? null : await bcrypt.hash(pass, 4),
      ...data,
    },
  });
}

export const signIn = (app: FastifyInstance, name: string, pass: string, cookies: Record<string, string> = {}) =>
  app.inject({ method: "POST", url: "/auth/login", cookies, payload: { emailOrUsername: name, password: pass } });

export async function setConfig(key: string, value: string) {
  const { prisma } = await import("../src/shared/prisma");
  await prisma.appConfig.update({ where: { key }, data: { value } });
}
