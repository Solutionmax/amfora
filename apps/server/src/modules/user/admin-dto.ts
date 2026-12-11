import { z } from "zod";

export const UserIdParamsSchema = z.object({ id: z.string().min(1).max(64).describe("User ID") });

export const LimitSourceSchema = z.enum(["own", "group", "default"]);

/** What the users list adds to every user: storage against the limit that applies, and the last sign in. */
export const UserListExtrasSchema = z.object({
  storageUsedBytes: z.number().describe("Files, received files and uploads in progress, in bytes"),
  effectiveStorageLimitBytes: z
    .number()
    .describe("The limit that applies: own, else the highest of their groups, else the default. 0: none"),
  storageLimitSource: LimitSourceSchema.describe("Where the limit comes from"),
  lastSignInAt: z.string().nullable().describe("The last sign in, ISO 8601, or null when never"),
});

const iso = z.string();

export const UserOverviewSchema = z.object({
  user: z.object({
    id: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    username: z.string(),
    email: z.string(),
    image: z.string().nullable(),
    isAdmin: z.boolean(),
    isActive: z.boolean(),
    createdAt: iso,
  }),
  storage: z.object({
    usedBytes: z.number(),
    sharedBytes: z.number().describe("The part of their files that sits in at least one share"),
    receivedBytes: z.number().describe("Files others sent them through their receive links"),
    limitBytes: z.number().nullable().describe("The limit that applies, null when there is none"),
    limitSource: LimitSourceSchema,
    ownLimitBytes: z.number().nullable(),
    groupLimitBytes: z.number().nullable(),
    defaultLimitBytes: z.number(),
  }),
  counts: z.object({
    files: z.number(),
    folders: z.number(),
    openShares: z.number(),
    openReceiveLinks: z.number(),
    secrets: z.number(),
  }),
  signIn: z.object({
    hasPassword: z.boolean(),
    twoFactorEnabled: z.boolean(),
    passkeys: z.array(z.object({ id: z.string(), name: z.string(), createdAt: iso, lastUsedAt: iso.nullable() })),
    providers: z.array(z.object({ id: z.string(), name: z.string(), linkedAt: iso })),
    lastSignInAt: iso.nullable(),
    lastSignInPlace: z.string().nullable(),
  }),
  groups: z.array(z.object({ id: z.string(), name: z.string(), memberCount: z.number() })),
});

export type UserOverview = z.infer<typeof UserOverviewSchema>;

export const ErrorWithCodeSchema = z.object({ error: z.string(), code: z.string().optional() });
