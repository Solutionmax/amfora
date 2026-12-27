import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";

import { prisma } from "../../shared/prisma";
import { storedForms, storedToken } from "../auth/link-token";
import { isNameFree } from "../user/identity";

export class InviteService {
  async generateInviteToken(adminUserId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 15);

    await prisma.inviteToken.create({
      data: {
        token: storedToken(token),
        expiresAt,
        createdBy: adminUserId,
      },
    });

    return { token, expiresAt };
  }

  async validateInviteToken(token: string): Promise<{ valid: boolean; used?: boolean; expired?: boolean }> {
    const inviteToken = await prisma.inviteToken.findFirst({ where: { token: { in: storedForms(token) } } });

    if (!inviteToken) {
      return { valid: false };
    }

    if (inviteToken.usedAt) {
      return { valid: false, used: true };
    }

    if (new Date() > inviteToken.expiresAt) {
      return { valid: false, expired: true };
    }

    return { valid: true };
  }

  async registerWithInvite(data: {
    token: string;
    firstName: string;
    lastName: string;
    username: string;
    email: string;
    password: string;
  }): Promise<{ id: string; username: string; email: string }> {
    const validation = await this.validateInviteToken(data.token);

    if (!validation.valid) {
      if (validation.used) {
        throw new Error("This invite link has already been used");
      }
      if (validation.expired) {
        throw new Error("This invite link has expired");
      }
      throw new Error("Invalid invite link");
    }

    if (!(await isNameFree(data.username))) throw new Error("Username already exists");
    if (!(await isNameFree(data.email))) throw new Error("Email already exists");

    const hashedPassword = await bcrypt.hash(data.password, 10);
    const result = await prisma.$transaction(async (tx) => {
      const consumed = await tx.inviteToken.updateMany({
        where: { token: { in: storedForms(data.token) }, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) throw new Error("Invalid, expired or already used invite link");
      const user = await tx.user.create({
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          username: data.username,
          email: data.email,
          password: hashedPassword,
          isAdmin: false,
          isActive: true,
        },
        select: {
          id: true,
          username: true,
          email: true,
        },
      });

      return user;
    });

    return result;
  }
}
