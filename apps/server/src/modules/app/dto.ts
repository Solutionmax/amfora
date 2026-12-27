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
  min: z.number().optional().describe("The lowest value of a number setting"),
  max: z.number().optional().describe("The highest value of a number setting"),
  lockedByServer: z.boolean().optional().describe("The server configuration forces this value"),
});

export const TestSmtpSchema = z
  .object({
    smtpConfig: z
      .object({
        smtpEnabled: z.string().describe("Whether SMTP is enabled ('true' or 'false')"),
        smtpHost: z.string().describe("SMTP server hostname or IP address (e.g., 'smtp.gmail.com')"),
        smtpPort: z
          .union([z.string(), z.number()])
          .transform(String)
          .describe("SMTP server port (typically 587 for TLS, 25 for non-secure)"),
        smtpUser: z.string().describe("Username for SMTP authentication (e.g., email address)"),
        smtpPass: z.string().describe("Password for SMTP authentication (for Gmail, use App Password)"),
        smtpSecure: z.string().optional().describe("Connection security method ('auto', 'ssl', 'tls', or 'none')"),
        smtpNoAuth: z.string().optional().describe("Disable SMTP authentication ('true' or 'false')"),
        smtpTrustSelfSigned: z.string().optional().describe("Trust self-signed certificates ('true' or 'false')"),
        smtpFromName: z.string().optional().describe("Name of the sender, the saved one when left out"),
        smtpFromEmail: z.string().optional().describe("Address of the sender, the saved one when left out"),
      })
      .optional()
      .describe("SMTP configuration to test. If not provided, uses currently saved configuration"),
  })
  .nullish()
  .describe("Request body containing SMTP configuration to test. Send empty body to test saved configuration");

export type TestSmtpInput = NonNullable<z.infer<typeof TestSmtpSchema>>;
