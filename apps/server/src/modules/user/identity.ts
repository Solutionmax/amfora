import type { Prisma, User } from "@prisma/client";

import { prisma } from "../../shared/prisma";

type DB = Prisma.TransactionClient;

/** A name that is taken. The message is for the person who typed it. */
export class IdentityTakenError extends Error {}

/** Accounts with this mail address, capitals or not, or with this user name. */
export async function usersNamed(name: string, db: DB = prisma): Promise<User[]> {
  const rows = await db.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "users" WHERE "email" = ${name} COLLATE NOCASE OR "username" = ${name}`;
  return rows.length === 0 ? [] : db.user.findMany({ where: { id: { in: rows.map((row) => row.id) } } });
}

const sameEmail = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The account of a mail address. Capitals do not count, but an exact match goes first. */
export async function findByEmail(email: string, db: DB = prisma): Promise<User | null> {
  const users = (await usersNamed(email, db)).filter((user) => sameEmail(user.email, email));
  return users.find((user) => user.email === email) ?? users[0] ?? null;
}

/**
 * Signing in takes a mail address or a user name, so both share one space: neither may be the mail
 * address or the user name of somebody else.
 */
export async function isNameFree(name: string, ownId: string | null = null, db: DB = prisma): Promise<boolean> {
  return (await usersNamed(name, db)).every((user) => user.id === ownId);
}

/** Give only what is new; what an account already has stays. */
export async function assertIdentityFree(
  wanted: { email?: string; username?: string },
  ownId: string | null = null,
  db: DB = prisma
): Promise<void> {
  if (wanted.email !== undefined && !(await isNameFree(wanted.email, ownId, db)))
    throw new IdentityTakenError("User with this email already exists");
  if (wanted.username !== undefined && !(await isNameFree(wanted.username, ownId, db)))
    throw new IdentityTakenError("User with this username already exists");
}
