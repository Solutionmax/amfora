export interface TwoFactorSetupRequest {
  appName?: string;
}

export interface TwoFactorSetupResponse {
  secret: string;
  qrCode: string;
  manualEntryKey: string;
}

export interface VerifySetupRequest {
  token: string;
  secret: string;
  /** Not for an account of an external provider, which has none. */
  password?: string;
}

export interface VerifySetupResponse {
  success: boolean;
  backupCodes: string[];
}

export interface VerifyTokenRequest {
  token: string;
}

export interface VerifyTokenResponse {
  success: boolean;
  method: "totp" | "backup";
}

/** Asked again for changes to the second step. */
export interface PasswordConfirmation {
  password: string;
}

export interface DisableTwoFactorResponse {
  success: boolean;
}

export interface GenerateBackupCodesResponse {
  backupCodes: string[];
}

export interface TwoFactorStatus {
  enabled: boolean;
  verified: boolean;
  availableBackupCodes: number;
}

export interface CompleteTwoFactorLoginRequest {
  challengeId: string;
  userId: string;
  token: string;
  rememberDevice?: boolean;
}

export interface LoginResponse {
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    username: string;
    email: string;
    image?: string | null;
    isAdmin: boolean;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
  };
  requiresTwoFactor?: boolean;
  challengeId?: string;
  userId?: string;
  message?: string;
}
