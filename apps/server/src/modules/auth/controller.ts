import { FastifyReply, FastifyRequest } from "fastify";

import { isSecureSite } from "../../env";
import { errorText } from "../../shared/error-text";
import { prisma } from "../../shared/prisma";
import { recordRequestActivity, recordVisitorActivity } from "../activity/activity";
import { ConfigService } from "../config/service";
import { relyingParty } from "../passkey/relying-party";
import { mustSetUpSecondStep } from "../two-factor/second-step";
import { usersNamed } from "../user/identity";
import { CompleteTwoFactorLoginSchema, LoginSchema, RequestPasswordResetSchema, ResetPasswordSchema } from "./dto";
import { AuthService, SignInRefused } from "./service";
import { isInvalidSessionError, issueSession } from "./session";
import { TrustedDeviceService } from "./trusted-device.service";

export class AuthController {
  private authService = new AuthService();
  private configService = new ConfigService();

  private getClientInfo(request: FastifyRequest) {
    const realIP = request.headers["x-real-ip"] as string;
    const realUserAgent = request.headers["x-user-agent"] as string;

    const userAgent = realUserAgent || request.headers["user-agent"] || "";
    const ipAddress =
      (process.env.TRUST_CLIENT_IP_HEADERS === "true" ? realIP : "") ||
      request.ip ||
      request.socket.remoteAddress ||
      "";

    return { userAgent, ipAddress };
  }

  private async recordSignIn(request: FastifyRequest, user: { id: string; firstName?: string; lastName?: string }) {
    await recordRequestActivity(request, {
      action: "account.signed_in",
      ownerId: user.id,
      actorId: user.id,
      actorName: `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || null,
    });
  }

  /** The name that was typed goes in the log only when it belongs to an account. */
  private async recordFailedSignIn(request: FastifyRequest, reason: string) {
    const typed = (request.body as { emailOrUsername?: unknown } | undefined)?.emailOrUsername;
    if (typeof typed !== "string" || !typed) return;
    const [user] = await usersNamed(typed).catch(() => []);
    await recordVisitorActivity(request, {
      action: "account.sign_in_failed",
      ownerId: user?.id ?? null,
      // The same name a successful sign in shows, so one person is one name in the log.
      actorName: user ? `${user.firstName} ${user.lastName}`.trim() : null,
      detail: reason,
    });
  }

  async login(request: FastifyRequest, reply: FastifyReply) {
    try {
      const input = LoginSchema.parse(request.body);
      const { userAgent, ipAddress } = this.getClientInfo(request);
      const result = await this.authService.login(input, userAgent, ipAddress, request.cookies["trusted-device"]);

      if ("requiresTwoFactor" in result) {
        return reply.send(result);
      }

      const user = result;
      const token = await issueSession(request, user.id, user.sessionVersion);

      reply.setCookie("token", token, {
        httpOnly: true,
        path: "/",
        secure: isSecureSite(),
        sameSite: isSecureSite() ? "lax" : "strict",
      });

      await this.recordSignIn(request, user);
      return reply.send({ user });
    } catch (error: any) {
      await this.recordFailedSignIn(request, error instanceof SignInRefused ? error.reason : errorText(error));
      return reply.status(400).send({ error: errorText(error) });
    }
  }

  async completeTwoFactorLogin(request: FastifyRequest, reply: FastifyReply) {
    try {
      const input = CompleteTwoFactorLoginSchema.parse(request.body);
      const { userAgent, ipAddress } = this.getClientInfo(request);
      const user = await this.authService.completeTwoFactorLogin(
        input.userId,
        input.token,
        input.rememberDevice,
        userAgent,
        ipAddress,
        input.challengeId
      );

      const deviceToken = input.rememberDevice
        ? await new TrustedDeviceService().addTrustedDevice(user.id, userAgent, ipAddress, user.sessionVersion)
        : null;
      const token = await issueSession(request, user.id, user.sessionVersion);
      if (deviceToken) {
        reply.setCookie("trusted-device", deviceToken, {
          httpOnly: true,
          secure: isSecureSite(),
          sameSite: "strict",
          path: "/",
          maxAge: 30 * 86400,
        });
      }

      reply.setCookie("token", token, {
        httpOnly: true,
        path: "/",
        secure: isSecureSite(),
        sameSite: isSecureSite() ? "lax" : "strict",
      });

      await this.recordSignIn(request, user);
      return reply.send({ user });
    } catch (error: any) {
      return reply.status(400).send({ error: errorText(error) });
    }
  }

  async logout(request: FastifyRequest, reply: FastifyReply) {
    let sid: string | undefined;
    try {
      await request.jwtVerify();
      sid = (request.user as any).sid;
    } catch (error) {
      if (!isInvalidSessionError(error)) {
        request.log.error({ err: error }, "Session lookup failed during logout");
        return reply.status(503).send({ error: "Session revocation failed. Try again." });
      }
      /* An absent/invalid/already revoked credential needs only cookie clearing. */
    }
    if (sid) {
      try {
        await prisma.$transaction([
          prisma.session.deleteMany({ where: { id: sid } }),
          prisma.credentialProof.deleteMany({ where: { sessionId: sid } }),
        ]);
      } catch (error) {
        request.log.error({ err: error }, "Session revocation failed");
        return reply.status(503).send({ error: "Session revocation failed. Try again." });
      }
    }
    reply.clearCookie("token", { path: "/" });
    reply.clearCookie("credential-proof", { path: "/" });
    return reply.send({ message: "Logout successful" });
  }

  async requestPasswordReset(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { email } = RequestPasswordResetSchema.parse(request.body);
      await this.authService.requestPasswordReset(email);
      return reply.send({
        message: "If an account exists with this email, a password reset link will be sent.",
      });
    } catch (error: any) {
      return reply.status(400).send({ error: errorText(error) });
    }
  }

  async resetPassword(request: FastifyRequest, reply: FastifyReply) {
    try {
      const input = ResetPasswordSchema.parse(request.body);
      await this.authService.resetPassword(input.token, input.password);
      return reply.send({ message: "Password reset successfully" });
    } catch (error: any) {
      return reply.status(400).send({ error: errorText(error) });
    }
  }

  async getCurrentUser(request: FastifyRequest, reply: FastifyReply) {
    try {
      let userId: string | null = null;
      try {
        await request.jwtVerify();
        userId = (request as any).user?.userId;
      } catch (err) {
        return reply.send({ user: null });
      }

      if (!userId) {
        return reply.send({ user: null });
      }

      const user = await this.authService.getUserById(userId);
      if (!user) {
        return reply.send({ user: null });
      }

      const claims = (request as any).user as { viaProvider?: boolean; viaApiKey?: boolean };
      const exempt = claims.viaProvider === true || claims.viaApiKey === true;
      // Only the caller's own answer: the setting itself is not public.
      const twoFactorSetupRequired = !exempt && (await mustSetUpSecondStep(userId));
      const account = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          password: true,
          authProviders: {
            where: { authProvider: { enabled: true } },
            select: { authProvider: { select: { name: true, displayName: true } } },
          },
        },
      });
      return reply.send({
        user: {
          ...user,
          twoFactorSetupRequired,
          hasPassword: !!account.password,
          reauthenticationProviders: account.authProviders.map((link) => link.authProvider),
        },
      });
    } catch (error: any) {
      return reply.status(400).send({ error: errorText(error) });
    }
  }

  async getTrustedDevices(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const devices = await this.authService.getTrustedDevices(userId);
      return reply.send({ devices });
    } catch (error: any) {
      return reply.status(400).send({ error: errorText(error) });
    }
  }

  async removeTrustedDevice(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { id } = request.params as { id: string };
      await this.authService.removeTrustedDevice(userId, id);
      return reply.send({ success: true, message: "Trusted device removed successfully" });
    } catch (error: any) {
      return reply.status(400).send({ error: errorText(error) });
    }
  }

  async removeAllTrustedDevices(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const result = await this.authService.removeAllTrustedDevices(userId);
      return reply.send(result);
    } catch (error: any) {
      return reply.status(400).send({ error: errorText(error) });
    }
  }

  async getAuthConfig(request: FastifyRequest, reply: FastifyReply) {
    try {
      const passwordAuthEnabled = await this.configService.getValue("passwordAuthEnabled");
      return reply.send({
        passwordAuthEnabled: passwordAuthEnabled === "true",
        passkeysAvailable: relyingParty() !== null && passwordAuthEnabled !== "false",
        passwordMinLength: Number(await this.configService.getValue("passwordMinLength")),
      });
    } catch (error: any) {
      return reply.status(400).send({ error: errorText(error) });
    }
  }
}
