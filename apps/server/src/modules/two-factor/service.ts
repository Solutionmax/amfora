import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import speakeasy from "speakeasy";

import { prisma } from "../../shared/prisma";
import { BLOCKED_MESSAGE, countFailure, isBlocked } from "../auth/login-attempts";

/** The code is wrong, or was used before. The sign in counts this for the account. */
export class InvalidCodeError extends Error {
  constructor() {
    super("Invalid verification code");
  }
}

export const CODE_USED = "This code was used before. Wait for the next one.";
const STEP_SECONDS = 30;

/**
 * The time step of the last code each user got in with: a code opens the door once. Kept in memory,
 * because a code lives for a minute and a half and one process answers all sign ins.
 */
const lastUsed = new Map<string, { secret: string; step: number }>();

/** Is this a code of now, or the one before or after? Then it is used from here on. */
function useCode(userId: string, secret: string, token: string): boolean {
  const time = Math.floor(Date.now() / 1000);
  const match = speakeasy.totp.verifyDelta({ secret, encoding: "base32", token, window: 1, time });
  if (!match) return false;
  const step = Math.floor(time / STEP_SECONDS) + match.delta;
  const last = lastUsed.get(userId);
  // Not a failed attempt: somebody who signs in on two devices types the same code twice.
  if (last?.secret === secret && step <= last.step) throw new Error(CODE_USED);
  lastUsed.set(userId, { secret, step });
  return true;
}

interface BackupCode {
  code: string;
  used: boolean;
}

export class TwoFactorResetError extends Error {
  constructor(
    readonly status: 400 | 404,
    message: string
  ) {
    super(message);
  }
}

export class TwoFactorService {
  /**
   * Generate a new 2FA secret and QR code for setup
   */
  async generateSetup(userId: string, userEmail: string, appName?: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, twoFactorEnabled: true },
    });

    if (!user) {
      throw new Error("User not found");
    }

    if (user.twoFactorEnabled) {
      throw new Error("Two-factor authentication is already enabled");
    }

    const secret = speakeasy.generateSecret({
      name: `${appName || "Amfora"}:${userEmail}`,
      issuer: appName || "Amfora",
      length: 32,
    });

    const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url || "");

    return {
      secret: secret.base32,
      qrCode: qrCodeUrl,
      manualEntryKey: secret.base32,
    };
  }

  /**
   * Verify setup token and enable 2FA. Asks for the password, so somebody at an open session cannot
   * lock the owner out. An account of an external provider has none, and is not asked for a code either.
   */
  async verifySetup(userId: string, token: string, secret: string, password?: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, password: true, twoFactorEnabled: true },
    });

    if (!user) {
      throw new Error("User not found");
    }

    if (user.twoFactorEnabled) {
      throw new Error("Two-factor authentication is already enabled");
    }

    if (user.password) await this.requirePassword(user, password);
    if (!useCode(userId, secret, token)) throw new InvalidCodeError();

    const backupCodes = await this.generateBackupCodes();

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          twoFactorEnabled: true,
          twoFactorSecret: secret,
          twoFactorBackupCodes: JSON.stringify(backupCodes),
          twoFactorVerified: true,
        },
      }),
      prisma.trustedDevice.deleteMany({ where: { userId } }),
    ]);

    return {
      success: true,
      backupCodes: backupCodes.map((bc) => bc.code),
    };
  }

  /**
   * Verify a 2FA token during login
   */
  async verifyToken(userId: string, token: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
        twoFactorBackupCodes: true,
      },
    });

    if (!user) {
      throw new Error("User not found");
    }

    if (!user.twoFactorEnabled || !user.twoFactorSecret) {
      throw new Error("Two-factor authentication is not enabled");
    }

    if (useCode(userId, user.twoFactorSecret, token)) {
      return { success: true, method: "totp" };
    }

    if (user.twoFactorBackupCodes) {
      const backupCodes: BackupCode[] = JSON.parse(user.twoFactorBackupCodes);
      const backupCodeIndex = backupCodes.findIndex((bc) => bc.code === token && !bc.used);

      if (backupCodeIndex !== -1) {
        backupCodes[backupCodeIndex].used = true;

        const consumed = await prisma.user.updateMany({
          where: { id: userId, twoFactorBackupCodes: user.twoFactorBackupCodes, twoFactorEnabled: true },
          data: {
            twoFactorBackupCodes: JSON.stringify(backupCodes),
          },
        });

        if (consumed.count !== 1) throw new InvalidCodeError();
        return { success: true, method: "backup" };
      }
    }

    throw new InvalidCodeError();
  }

  /**
   * A fresh proof of the password. Guessing it with a stolen session hits the same limit as the
   * sign in; a right password does not clear the failures, only a real sign in does.
   */
  private async requirePassword(user: { id: string; password: string | null }, password: string | undefined) {
    if (!user.password || !password) throw new Error("Password verification required");
    if (await isBlocked(user.id)) throw new Error(BLOCKED_MESSAGE);
    if (!(await bcrypt.compare(password, user.password))) {
      await countFailure(user.id);
      throw new Error("Invalid password");
    }
  }

  /**
   * Disable 2FA for a user
   */
  async disable2FA(userId: string, password: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        password: true,
        twoFactorEnabled: true,
      },
    });

    if (!user) {
      throw new Error("User not found");
    }

    if (!user.twoFactorEnabled) {
      throw new Error("Two-factor authentication is not enabled");
    }

    await this.requirePassword(user, password);
    await this.switchOff(userId);

    return { success: true };
  }

  /**
   * An administrator switches off the two step sign in of somebody else, for someone who lost
   * the phone. Passkeys stay.
   */
  async resetFor(targetId: string) {
    const user = await prisma.user.findUnique({ where: { id: targetId }, select: { twoFactorEnabled: true } });
    if (!user) throw new TwoFactorResetError(404, "User not found");
    if (!user.twoFactorEnabled) throw new TwoFactorResetError(400, "Two step sign in is not switched on");

    await this.switchOff(targetId);
  }

  /** The secret, the backup codes, the remembered devices and a sign in that is under way all go. */
  private async switchOff(userId: string) {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { twoFactorEnabled: false, twoFactorSecret: null, twoFactorBackupCodes: null, twoFactorVerified: false },
      }),
      prisma.trustedDevice.deleteMany({ where: { userId } }),
      prisma.loginChallenge.deleteMany({ where: { userId } }),
    ]);
  }

  /**
   * Generate new backup codes
   */
  async generateNewBackupCodes(userId: string, password?: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, password: true, twoFactorEnabled: true },
    });

    if (!user) {
      throw new Error("User not found");
    }

    if (!user.twoFactorEnabled) {
      throw new Error("Two-factor authentication is not enabled");
    }

    if (user.password) await this.requirePassword(user, password);
    const backupCodes = await this.generateBackupCodes();

    await prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorBackupCodes: JSON.stringify(backupCodes),
      },
    });

    return backupCodes.map((bc) => bc.code);
  }

  /**
   * Get 2FA status for a user
   */
  async getStatus(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        twoFactorEnabled: true,
        twoFactorVerified: true,
        twoFactorBackupCodes: true,
      },
    });

    if (!user) {
      throw new Error("User not found");
    }

    let availableBackupCodes = 0;
    if (user.twoFactorBackupCodes) {
      const backupCodes: BackupCode[] = JSON.parse(user.twoFactorBackupCodes);
      availableBackupCodes = backupCodes.filter((bc) => !bc.used).length;
    }

    return {
      enabled: user.twoFactorEnabled,
      verified: user.twoFactorVerified,
      availableBackupCodes,
    };
  }

  /**
   * Generate backup codes
   */
  private async generateBackupCodes(): Promise<BackupCode[]> {
    const codes: BackupCode[] = [];

    for (let i = 0; i < 10; i++) {
      const code = crypto.randomBytes(4).toString("hex").toUpperCase();
      codes.push({
        code: code.match(/.{1,4}/g)?.join("-") || code,
        used: false,
      });
    }

    return codes;
  }

  /**
   * Check if user has 2FA enabled
   */
  async isEnabled(userId: string): Promise<boolean> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { twoFactorEnabled: true },
    });

    return user?.twoFactorEnabled ?? false;
  }
}
