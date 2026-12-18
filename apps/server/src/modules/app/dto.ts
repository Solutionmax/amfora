import { z } from "zod";

export const UpdateConfigSchema = z.object({
  key: z.string().describe("The config key"),
  value: z.string().describe("The config value"),
});

export const BulkUpdateConfigSchema = z
  .array(
    z.object({
      key: z.string().describe("The config key"),
      value: z.string().describe("The config value"),
    })
  )
  .max(1000);

export const ConfigResponseSchema = z.object({
  key: z.string().describe("The config key"),
  value: z.string().describe("The config value"),
  type: z.string().describe("The config type"),
  group: z.string().describe("The config group"),
  updatedAt: z.date().describe("The config update date"),
  lockedByServer: z.boolean().optional().describe("The server configuration forces this value"),
});
