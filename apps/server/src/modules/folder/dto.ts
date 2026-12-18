import { z } from "zod";

export const RegisterFolderSchema = z.object({
  name: z.string().min(1, "A folder name is required"),
  description: z.string().optional(),
  objectName: z.string().min(1, "An object name is required"),
  parentId: z.string().optional(),
});

export const UpdateFolderSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional().nullable(),
});

export const MoveFolderSchema = z.object({
  parentId: z.string().nullable(),
});

export const CheckFolderSchema = z.object({
  name: z.string().min(1, "A folder name is required"),
  description: z.string().optional(),
  objectName: z.string().min(1, "An object name is required"),
  parentId: z.string().optional(),
});

export const ListFoldersSchema = z.object({
  parentId: z.string().optional(),
  recursive: z.string().optional().default("true"),
});

export type RegisterFolderInput = z.infer<typeof RegisterFolderSchema>;
export type UpdateFolderInput = z.infer<typeof UpdateFolderSchema>;
export type MoveFolderInput = z.infer<typeof MoveFolderSchema>;
export type CheckFolderInput = z.infer<typeof CheckFolderSchema>;
export type ListFoldersInput = z.infer<typeof ListFoldersSchema>;
