import { z } from "zod";

/**
 * A new password. The shortest length is a setting that can change while the server runs, so it is
 * not part of a schema: validatePasswordMiddleware checks it on every route that sets a password.
 */
export const NewPasswordSchema = z
  .string()
  .min(1, "Password is required")
  .describe("User password, at least as long as the shortest password in Settings");

/** Signing in never judges the length: the password is right or wrong. */
export const LoginSchema = z.object({
  emailOrUsername: z.string().min(1, "Email or username is required").describe("User email or username"),
  password: z.string().min(1, "Password is required").describe("User password"),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const RequestPasswordResetSchema = z.object({
  email: z.string().email("Invalid email").describe("User email"),
});

export const ResetPasswordSchema = z.object({
  token: z.string().min(1, "Token is required").describe("Reset password token"),
  password: NewPasswordSchema,
});

export const CompleteTwoFactorLoginSchema = z.object({
  challengeId: z.string().regex(/^[a-f0-9]{64}$/),
  userId: z.string().min(1, "User ID is required").describe("User ID"),
  token: z.string().min(6, "Two-factor authentication code must be at least 6 characters").describe("2FA token"),
  rememberDevice: z.boolean().optional().default(false).describe("Remember this device for 30 days"),
});

export type CompleteTwoFactorLoginInput = z.infer<typeof CompleteTwoFactorLoginSchema>;
