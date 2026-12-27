import { z } from "zod";

import { scanSchema } from "../scan/schema";

/** Generous ceilings on lists a client sends, so one request cannot carry an unbounded array. */
const MAX_SHARE_ITEMS = 1000;
const MAX_RECIPIENTS = 100;
/** The largest number the database keeps in this field is 2147483647. */
const ViewLimit = z.number().int().min(1).max(2147483647);

export const CreateShareSchema = z
  .object({
    name: z.string().optional().describe("The share name"),
    description: z.string().optional().describe("The share description"),
    expiration: z
      .string()
      .datetime({
        error: "The end date must be in the ISO 8601 format (2026-02-06T13:20:49Z)",
      })
      .optional(),
    files: z.array(z.string()).max(MAX_SHARE_ITEMS).optional().describe("The file IDs"),
    folders: z.array(z.string()).max(MAX_SHARE_ITEMS).optional().describe("The folder IDs"),
    password: z.string().optional().describe("The share password"),
    maxViews: ViewLimit.optional().nullable().describe("The maximum number of views"),
    recipients: z.array(z.string().email()).max(MAX_RECIPIENTS).optional().describe("The recipient emails"),
    groupId: z.string().nullable().optional().describe("Limit the share to the members of this group"),
  })
  .refine(
    (data) => {
      const hasFiles = data.files && data.files.length > 0;
      const hasFolders = data.folders && data.folders.length > 0;
      return hasFiles || hasFolders;
    },
    {
      error: "At least one file or folder must be selected to create a share",
    }
  );

export const UpdateShareSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  description: z.string().optional(),
  // Missing leaves the end date alone, null clears it.
  expiration: z.string().datetime().nullable().optional(),
  password: z.string().optional(),
  maxViews: ViewLimit.optional().nullable(),
  recipients: z.array(z.string().email()).max(MAX_RECIPIENTS).optional(),
  // Missing leaves the group alone, null makes the share open to anyone with the link again.
  groupId: z.string().nullable().optional(),
});

export const ShareAliasResponseSchema = z.object({
  id: z.string(),
  alias: z.string(),
  shareId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const ShareFileSchema = z.object({
  id: z.string().describe("The file ID"),
  name: z.string().describe("The file name"),
  description: z.string().nullable().describe("The file description"),
  extension: z.string().describe("The file extension"),
  size: z.string().describe("The file size"),
  objectName: z.string().describe("The file object name"),
  userId: z.string().describe("The user ID"),
  folderId: z.string().nullable().describe("The folder ID containing this file"),
  ...scanSchema,
  createdAt: z.string().describe("The file creation date"),
  updatedAt: z.string().describe("The file update date"),
});

const ShareFolderSchema = z.object({
  id: z.string().describe("The folder ID"),
  name: z.string().describe("The folder name"),
  description: z.string().nullable().describe("The folder description"),
  objectName: z.string().describe("The folder object name"),
  parentId: z.string().nullable().describe("The parent folder ID"),
  userId: z.string().describe("The user ID"),
  totalSize: z.string().nullable().describe("The total size of folder contents"),
  createdAt: z.string().describe("The folder creation date"),
  updatedAt: z.string().describe("The folder update date"),
  _count: z
    .object({
      files: z.number().describe("Number of files in folder"),
      children: z.number().describe("Number of subfolders"),
    })
    .optional(),
});

export const ShareResponseSchema = z.object({
  id: z.string().describe("The share ID"),
  name: z.string().nullable().describe("The share name"),
  description: z.string().nullable().describe("The share description"),
  expiration: z.string().nullable().describe("The share expiration date"),
  views: z.number().describe("The number of views"),
  downloads: z
    .number()
    .optional()
    .describe("Downloads through this share that the activity log still holds; only in the list of your own shares"),
  createdAt: z.string().describe("The share creation date"),
  updatedAt: z.string().describe("The share update date"),
  creatorId: z.string().describe("The creator ID"),
  groupId: z.string().nullable().optional().describe("The group whose members may open the share"),
  group: z.object({ id: z.string(), name: z.string() }).nullable().optional(),
  notifyOnDownload: z.boolean().optional().describe("Email the maker when a file is downloaded"),
  remindBeforeExpiry: z.boolean().optional().describe("Email the maker three days before the end date"),
  source: z
    .string()
    .nullable()
    .optional()
    .describe("capio for a share Capio made; only in the list of your own shares. A label only."),
  security: z.object({
    maxViews: z.number().nullable().describe("The maximum number of views"),
    hasPassword: z.boolean().describe("Whether the share has a password"),
  }),
  files: z.array(ShareFileSchema),
  folders: z.array(ShareFolderSchema),
  recipients: z.array(
    z.object({
      id: z.string().describe("The recipient ID"),
      email: z.string().email().describe("The recipient email"),
      createdAt: z.string().describe("The recipient creation date"),
      updatedAt: z.string().describe("The recipient update date"),
    })
  ),
  alias: ShareAliasResponseSchema.nullable(),
});

/**
 * What anybody but the maker gets of a share: the files, not who else it was sent to, whose
 * account it is or which mails the maker asked for.
 */
export const VisitorShareSchema = ShareResponseSchema.omit({
  creatorId: true,
  recipients: true,
  notifyOnDownload: true,
  remindBeforeExpiry: true,
}).extend({
  files: z.array(ShareFileSchema.omit({ userId: true })),
  folders: z.array(ShareFolderSchema.omit({ userId: true })),
});

export const UpdateSharePasswordSchema = z.object({
  password: z.string().nullable().describe("The new password. Send null to remove password"),
});

export const UpdateShareItemsSchema = z
  .object({
    files: z.array(z.string().min(1, "File ID is required").describe("The file IDs")).max(MAX_SHARE_ITEMS).optional(),
    folders: z
      .array(z.string().min(1, "Folder ID is required").describe("The folder IDs"))
      .max(MAX_SHARE_ITEMS)
      .optional(),
  })
  .refine(
    (data) => {
      const hasFiles = data.files && data.files.length > 0;
      const hasFolders = data.folders && data.folders.length > 0;
      return hasFiles || hasFolders;
    },
    {
      error: "At least one file or folder must be provided",
    }
  );

export const UpdateShareRecipientsSchema = z.object({
  emails: z.array(z.string().email("Invalid email format").describe("The recipient emails")).max(MAX_RECIPIENTS),
});

export const CreateShareAliasSchema = z.object({
  shareId: z.string().describe("The share ID"),
  alias: z
    .string()
    .regex(/^[a-zA-Z0-9-]+$/, "Alias must contain only letters, numbers, and hyphens")
    .min(3, "Alias must be at least 3 characters long")
    .max(30, "Alias must not exceed 30 characters")
    .describe("The custom alias for the share"),
});

export type CreateShareInput = z.infer<typeof CreateShareSchema>;
export type UpdateShareInput = z.infer<typeof UpdateShareSchema>;
export type ShareResponse = z.infer<typeof ShareResponseSchema>;
