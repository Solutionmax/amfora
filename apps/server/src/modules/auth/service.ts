import type { User } from "@prisma/client";
import bcrypt from "bcryptjs";

import { prisma } from "../../shared/prisma";
import { ConfigService } from "../config/service";
import { EmailService } from "../email/service";
import { InvalidCodeError, TwoFactorService } from "../two-factor/service";
import { UserResponseSchema } from "../user/dto";
import { PrismaUserRepository } from "../user/repository";
import { LoginInput } from "./dto";
import { storedForms, storedToken } from "./link-token";
import { BLOCKED_MESSAGE, clearFailures, countFailure, isBlocked } from "./login-attempts";
import { challengeHash, createLoginChallenge, credentialFingerprint, validLoginChallenge } from "./login-challenge";
import { newSecret } from "./session";
import { TrustedDeviceService } from "./trusted-device.service";

const INVALID_CREDENTIALS = "Invalid credentials";
/** Nobody has this password. */
const nobodysPassword = bcrypt.hash(newSecret(), 10);

/** Everybody without the right password gets the same message; the reason is for the activity log. */
export class SignInRefused extends Error {
  constructor(readonly reason: string) {
    super(INVALID_CREDENTIALS);
  }
}

export class AuthService {
  private userRepository = new PrismaUserRepository();
  private configService = new ConfigService();
  private emailService = new EmailService();
  private twoFactorService = new TwoFactorService();
  private trustedDeviceService = new TrustedDeviceService();

  /**
   * The account that goes with this name and password. Whoever does not have the right password is
   * told the same, whatever the reason: unknown, blocked, or an account of an external provider.
   */
  private async provePassword(name: string, password: string): Promise<User> {
    const candidates = await this.userRepository.findSignInCandidates(name);
    let user: User | undefined;
    // Without an account or a password there is still a comparison, so the answer takes as long.
    for (const candidate of candidates.length > 0 ? candidates : [null]) {
      const isRight = await bcrypt.compare(password, candidate?.password ?? (await nobodysPassword));
      if (candidate?.password && isRight) {
        user = candidate;
        break;
      }
    }
    // A name from before 2.6.1 can be the address of somebody else. The right password for one account
    // is then a wrong guess for the one before it.
    for (const other of user ? candidates.slice(0, candidates.indexOf(user)) : [])
      if (other.password && !(await isBlocked(other.id))) await countFailure(other.id);

    if (!user) {
      let reason = INVALID_CREDENTIALS;
      for (const candidate of candidates) {
        if (!candidate.password) reason = "This account signs in with an external provider";
        else if (await isBlocked(candidate.id)) reason = BLOCKED_MESSAGE;
        else await countFailure(candidate.id);
      }
      throw new SignInRefused(reason);
    }

    // The right password too: another answer here would tell a guesser to come back after the pause.
    if (await isBlocked(user.id)) throw new SignInRefused(BLOCKED_MESSAGE);
    if (!user.isActive) throw new Error("Account is inactive. Please contact an administrator.");
    return user;
  }

  async login(data: LoginInput, userAgent?: string, ipAddress?: string, trustedToken?: string) {
    const passwordAuthEnabled = await this.configService.getValue("passwordAuthEnabled");
    if (passwordAuthEnabled === "false") {
      throw new Error("Password authentication is disabled. Please use an external authentication provider.");
    }

    const user = await this.provePassword(data.emailOrUsername, data.password);

    const has2FA = await this.twoFactorService.isEnabled(user.id);

    // With a second step the failures stay until that is done too, or a password alone would clear them.
    if (has2FA && !(trustedToken && (await this.trustedDeviceService.isDeviceTrusted(user, trustedToken)))) {
      return {
        requiresTwoFactor: true,
        userId: user.id,
        challengeId: await createLoginChallenge(user),
        message: "Two-factor authentication required",
      };
    }

    await clearFailures(user.id);
    return { ...UserResponseSchema.parse(user), sessionVersion: user.sessionVersion };
  }

  async completeTwoFactorLogin(
    userId: string,
    token: string,
    rememberDevice: boolean = false,
    userAgent?: string,
    ipAddress?: string,
    challengeId?: string
  ) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) throw new Error("Login challenge is invalid or expired");
    if (!challengeId || challengeId.length !== 64) throw new Error("Password verification required");
    const id = challengeHash(challengeId);
    const challenge = await prisma.loginChallenge.findUnique({ where: { id } });
    if (!validLoginChallenge(challenge, userId, credentialFingerprint(user)))
      throw new Error("Login challenge is invalid or expired");
    if (!user.isActive) throw new Error("Account is inactive. Please contact an administrator.");
    if (await isBlocked(userId)) throw new Error(BLOCKED_MESSAGE);
    const attempt = await prisma.loginChallenge.updateMany({
      where: { id, attempts: { lt: 5 }, expiresAt: { gt: new Date() } },
      data: { attempts: { increment: 1 } },
    });
    if (attempt.count !== 1) throw new Error("Login challenge is invalid or expired");

    try {
      await this.twoFactorService.verifyToken(userId, token);
    } catch (error) {
      // Counts for the account like a wrong password, so a new password step gives no new tries.
      if (error instanceof InvalidCodeError) await countFailure(userId);
      throw error;
    }

    const consumed = await prisma.loginChallenge.deleteMany({ where: { id, expiresAt: { gt: new Date() } } });
    if (consumed.count !== 1) throw new Error("Login challenge has already been used");
    await clearFailures(userId);

    return { ...UserResponseSchema.parse(user), sessionVersion: user.sessionVersion };
  }

  /**
   * Somebody asks for a reset link. They get no word about whether the account exists or the mail
   * went out, so the mail is not waited for and an error only goes to the log.
   */
  async requestPasswordReset(email: string) {
    const passwordAuthEnabled = await this.configService.getValue("passwordAuthEnabled");
    if (passwordAuthEnabled === "false") {
      throw new Error("Password authentication is disabled. Password reset is not available.");
    }

    void this.userRepository
      .findUserByEmail(email)
      .then((user) => (user ? this.sendResetLink(user) : undefined))
      .catch((error) => console.error("Password reset link:", error instanceof Error ? error.message : error));
  }

  /** Makes a reset link and mails it to the address of the account. Throws when the mail cannot go out. */
  async sendResetLink(user: { id: string; email: string }) {
    const token = newSecret();
    const expirationSeconds = Number(await this.configService.getValue("passwordResetTokenExpiration"));

    await prisma.passwordReset.create({
      data: {
        userId: user.id,
        token: storedToken(token),
        expiresAt: new Date(Date.now() + expirationSeconds * 1000),
      },
    });
    await this.emailService.sendPasswordResetEmail(user.email, token);
  }

  async resetPassword(token: string, newPassword: string) {
    const passwordAuthEnabled = await this.configService.getValue("passwordAuthEnabled");
    if (passwordAuthEnabled === "false") {
      throw new Error("Password authentication is disabled. Password reset is not available.");
    }

    const resetRequest = await prisma.passwordReset.findFirst({
      where: {
        token: { in: storedForms(token) },
        used: false,
        expiresAt: {
          gt: new Date(),
        },
      },
      include: {
        user: true,
      },
    });

    if (!resetRequest) {
      throw new Error("Invalid or expired reset token");
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordReset.updateMany({
        where: { id: resetRequest.id, used: false, expiresAt: { gt: new Date() } },
        data: { used: true },
      });
      if (consumed.count !== 1) throw new Error("Invalid or expired reset token");
      await tx.user.update({
        where: { id: resetRequest.userId },
        data: { password: hashedPassword, sessionVersion: { increment: 1 } },
      });
      await tx.session.deleteMany({ where: { userId: resetRequest.userId } });
      await tx.trustedDevice.deleteMany({ where: { userId: resetRequest.userId } });
      await tx.loginChallenge.deleteMany({ where: { userId: resetRequest.userId } });
      await tx.credentialProof.deleteMany({ where: { userId: resetRequest.userId } });
      // The pause was for guesses at the old password.
      await tx.loginAttempt.deleteMany({ where: { userId: resetRequest.userId } });
      await tx.passwordReset.updateMany({ where: { userId: resetRequest.userId, used: false }, data: { used: true } });
    });
  }

  async getUserById(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new Error("User not found");
    }
    return UserResponseSchema.parse(user);
  }

  async getTrustedDevices(userId: string) {
    return await this.trustedDeviceService.getUserTrustedDevices(userId);
  }

  async removeTrustedDevice(userId: string, deviceId: string) {
    return await this.trustedDeviceService.removeTrustedDevice(userId, deviceId);
  }

  async removeAllTrustedDevices(userId: string) {
    const result = await this.trustedDeviceService.removeAllTrustedDevices(userId);
    return {
      success: true,
      message: "All trusted devices removed successfully",
      removedCount: result.count,
    };
  }
}
