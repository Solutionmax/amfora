import { z } from "zod";

const FileSize = z
  .number({ error: (issue) => (issue.input === undefined ? "A file size is required" : "The size must be a number") })
  .int()
  .min(0, "The size cannot be below zero");

export const RegisterFileSchema = z.object({
  name: z.string().min(1, "A file name is required"),
  description: z.string().optional(),
  extension: z.string().min(1, "A file extension is required"),
  size: FileSize,
  objectName: z.string().min(1, "An object name is required"),
  folderId: z.string().optional(),
});

export const CheckFileSchema = z.object({
  name: z.string().min(1, "A file name is required"),
  description: z.string().optional(),
  extension: z.string().min(1, "A file extension is required"),
  size: FileSize,
  objectName: z.string().min(1, "An object name is required"),
  folderId: z.string().optional(),
});

export type RegisterFileInput = z.infer<typeof RegisterFileSchema>;
export type CheckFileInput = z.infer<typeof CheckFileSchema>;

export const UpdateFileSchema = z.object({
  name: z.string().optional().describe("The file name"),
  description: z.string().optional().nullable().describe("The file description"),
});

export const MoveFileSchema = z.object({
  folderId: z.string().nullable(),
});

export const ListFilesSchema = z.object({
  folderId: z.string().optional().describe("The folder ID"),
  recursive: z.string().optional().default("true").describe("Include files from subfolders"),
  limit: z.coerce.number().int().min(1).max(1000).optional().describe("Answer in pages of this many files"),
  cursor: z.string().optional().describe("With a limit: the nextCursor of the page before"),
});

export type UpdateFileInput = z.infer<typeof UpdateFileSchema>;
export type MoveFileInput = z.infer<typeof MoveFileSchema>;
export type ListFilesInput = z.infer<typeof ListFilesSchema>;
