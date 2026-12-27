import { Prisma } from "@prisma/client";

const TAKEN = "P2002";
const NOT_FOUND = "P2025";
const UNEXPECTED = "Something went wrong. Please try again.";

const isDatabaseError = (error: unknown): error is Error =>
  error instanceof Prisma.PrismaClientKnownRequestError ||
  error instanceof Prisma.PrismaClientUnknownRequestError ||
  error instanceof Prisma.PrismaClientValidationError ||
  error instanceof Prisma.PrismaClientInitializationError ||
  error instanceof Prisma.PrismaClientRustPanicError;

/**
 * The sentence an answer may carry for this error. What the database says names tables, columns and
 * queries, so that goes to the log and the caller gets plain words.
 */
export function errorText(error: unknown): string {
  if (isDatabaseError(error)) {
    console.error("Database error:", error);
    const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;
    if (code === TAKEN) return "That already exists.";
    if (code === NOT_FOUND) return "Not found.";
    return UNEXPECTED;
  }
  return error instanceof Error ? error.message : UNEXPECTED;
}
