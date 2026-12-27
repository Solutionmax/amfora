import crypto from "node:crypto";

import { prisma } from "../../shared/prisma";
import { secretHash, SessionError } from "./session";

type SecondStep = { id: string; twoFactorSecret: string | null };

/**
 * A device is remembered for the second step it passed. After setting up a new one, an old cookie
 * says nothing, also when its row was left behind by a version that did not remove it.
 */
const deviceHash = (user: SecondStep, token: string) => secretHash(JSON.stringify([token, user.twoFactorSecret]));

export class TrustedDeviceService {
  async isDeviceTrusted(user: SecondStep, token: string): Promise<boolean> {
    if (!/^[a-f0-9]{64}$/.test(token)) return false;
    const device = await prisma.trustedDevice.findFirst({
      where: { userId: user.id, deviceHash: deviceHash(user, token), expiresAt: { gt: new Date() } },
    });
    if (!device) return false;
    await prisma.trustedDevice.update({ where: { id: device.id }, data: { lastUsedAt: new Date() } });
    return true;
  }

  async addTrustedDevice(
    userId: string,
    userAgent: string,
    ipAddress: string,
    verifiedVersion: number
  ): Promise<string> {
    const token = crypto.randomBytes(32).toString("hex");
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user?.isActive || user.sessionVersion !== verifiedVersion)
        throw new SessionError("Credentials changed. Sign in again.");
      await tx.trustedDevice.create({
        data: {
          userId,
          deviceHash: deviceHash(user, token),
          userAgent,
          ipAddress,
          expiresAt: new Date(Date.now() + 30 * 86400000),
          lastUsedAt: new Date(),
        },
      });
    });
    return token;
  }

  async cleanupExpiredDevices(): Promise<void> {
    await prisma.trustedDevice.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });
  }

  async getUserTrustedDevices(userId: string) {
    return prisma.trustedDevice.findMany({
      where: {
        userId,
        expiresAt: {
          gt: new Date(),
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async removeTrustedDevice(userId: string, deviceId: string): Promise<void> {
    await prisma.trustedDevice.deleteMany({
      where: {
        id: deviceId,
        userId,
      },
    });
  }

  async removeAllTrustedDevices(userId: string): Promise<{ count: number }> {
    const result = await prisma.trustedDevice.deleteMany({
      where: {
        userId,
      },
    });
    return { count: result.count };
  }
}
