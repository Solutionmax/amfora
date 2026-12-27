import { FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";

import { prisma } from "../../shared/prisma";
import { getSharePassword } from "../../shared/share-password";
import { actorOf, recordRequestActivity, recordVisitorActivity } from "../activity/activity";
import { capioSourceOf } from "../capio/caller";
import { grantShareDownload, hasOpenedShare } from "../file/share-download-grant";
import { callerOf, GroupRefusal, sendGroupRefusal, type Caller } from "../group/access";
import {
  CreateShareSchema,
  UpdateShareItemsSchema,
  UpdateSharePasswordSchema,
  UpdateShareRecipientsSchema,
  UpdateShareSchema,
  VisitorShareSchema,
} from "./dto";
import { NO_MAIL_SENT } from "./recipients";
import { ShareService } from "./service";

/** The member who opened a group share is the actor of the line; a visitor of an open share stays unnamed. */
async function groupActor(caller: Caller | null, share: { groupId?: string | null }) {
  return caller && share.groupId ? actorOf(caller.userId) : {};
}

const OPEN_ERROR_STATUS: Record<string, number> = {
  "Share not found": 404,
  "Share has reached maximum views": 403,
  "Share has expired": 410,
};

const CHANGE_ERROR_STATUS: Record<string, number> = {
  "Share not found": 404,
  "Unauthorized to update this share": 401,
};

export class ShareController {
  private shareService = new ShareService();

  private async recordWrongPassword(request: FastifyRequest, where: { id: string } | { alias: { alias: string } }) {
    const share = await prisma.share
      .findFirst({ where, select: { id: true, name: true, creatorId: true } })
      .catch(() => null);
    if (!share) return;
    await recordVisitorActivity(request, {
      action: "share.password_failed",
      ownerId: share.creatorId,
      subject: share.name,
      subjectId: share.id,
    });
  }

  async createShare(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const input = CreateShareSchema.parse(request.body);
      const share = await this.shareService.createShare(
        input,
        userId,
        (request as any).user?.viaApiKey === true,
        capioSourceOf(request)?.source ?? null
      );
      await recordRequestActivity(request, {
        action: "share.created",
        ownerId: userId,
        subject: share.name,
        subjectId: share.id,
        ...(await actorOf(userId)),
      });
      return reply.status(201).send({ share });
    } catch (error: any) {
      console.error("Create Share Error:", error);
      if (error instanceof ZodError) {
        return reply.status(400).send({ error: error.issues });
      }
      return reply.status(400).send({ error: error.message || "Unknown error occurred" });
    }
  }

  async listUserShares(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const shares = await this.shareService.listUserShares(userId);
      return reply.send({ shares });
    } catch (error: any) {
      return reply.status(400).send({ error: error.message });
    }
  }

  async getShare(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { shareId } = request.params as { shareId: string };
      const password = getSharePassword(request);

      const caller = await callerOf(request);
      const userId = caller?.userId;

      const share = await this.shareService.getShare(shareId, password, caller, (opened) =>
        hasOpenedShare(request, opened)
      );
      await grantShareDownload(request, reply, share.id);
      // The maker looking at their own share is not a visit.
      if (share.creatorId !== userId) {
        await recordVisitorActivity(request, {
          action: "share.opened",
          ownerId: share.creatorId,
          subject: share.name,
          subjectId: share.id,
          ...(await groupActor(caller, share)),
        });
      }
      return reply.send({ share: share.creatorId === userId ? share : VisitorShareSchema.parse(share) });
    } catch (error: any) {
      if (error instanceof GroupRefusal) return sendGroupRefusal(reply, error.verdict);
      if (error.message === "Invalid password") {
        await this.recordWrongPassword(request, { id: (request.params as { shareId: string }).shareId });
      }
      return this.sendOpenError(reply, error);
    }
  }

  private sendOpenError(reply: FastifyReply, error: any) {
    const status = OPEN_ERROR_STATUS[error.message] ?? 400;
    return reply.status(status).send({ error: error.message });
  }

  private sendChangeError(reply: FastifyReply, error: any) {
    return reply.status(CHANGE_ERROR_STATUS[error.message] ?? 400).send({ error: error.message });
  }

  async updateShare(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized" });
      }

      const { id, ...updateData } = UpdateShareSchema.parse(request.body);
      const share = await this.shareService.updateShare(
        id,
        updateData,
        userId,
        (request as any).user?.viaApiKey === true
      );
      return reply.send({ share });
    } catch (error: any) {
      console.error("Update Share Error:", error);
      return this.sendChangeError(reply, error);
    }
  }

  async updatePassword(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { shareId } = request.params as { shareId: string };
      const { password } = UpdateSharePasswordSchema.parse(request.body);

      const share = await this.shareService.updateSharePassword(shareId, userId, password);
      return reply.send({ share });
    } catch (error: any) {
      if (error.message === "Share not found") {
        return reply.status(404).send({ error: error.message });
      }
      if (error.message === "Unauthorized to update this share") {
        return reply.status(401).send({ error: error.message });
      }
      return reply.status(400).send({ error: error.message });
    }
  }

  async addItems(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { shareId } = request.params as { shareId: string };
      const { files, folders } = UpdateShareItemsSchema.parse(request.body);

      const share = await this.shareService.addItemsToShare(shareId, userId, files || [], folders || []);
      return reply.send({ share });
    } catch (error: any) {
      if (error.message === "Share not found") {
        return reply.status(404).send({ error: error.message });
      }
      if (error.message === "Unauthorized to update this share") {
        return reply.status(401).send({ error: error.message });
      }
      if (error.message.startsWith("Files not found:") || error.message.startsWith("Folders not found:")) {
        return reply.status(404).send({ error: error.message });
      }
      return reply.status(400).send({ error: error.message });
    }
  }

  async removeItems(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { shareId } = request.params as { shareId: string };
      const { files, folders } = UpdateShareItemsSchema.parse(request.body);

      const share = await this.shareService.removeItemsFromShare(shareId, userId, files || [], folders || []);
      return reply.send({ share });
    } catch (error: any) {
      if (error.message === "Share not found") {
        return reply.status(404).send({ error: error.message });
      }
      if (error.message === "Unauthorized to update this share") {
        return reply.status(401).send({ error: error.message });
      }
      return reply.status(400).send({ error: error.message });
    }
  }

  async deleteShare(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { id } = request.params as { id: string };

      const share = await this.shareService.findShareById(id);
      if (share.creatorId !== userId) {
        return reply.status(401).send({ error: "Unauthorized to delete this share" });
      }

      const deleted = await this.shareService.deleteShare(id);
      await recordRequestActivity(request, {
        action: "share.deleted",
        ownerId: userId,
        subject: share.name,
        subjectId: share.id,
        ...(await actorOf(userId)),
      });
      return reply.send({ share: deleted });
    } catch (error: any) {
      return this.sendChangeError(reply, error);
    }
  }

  async addRecipients(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { shareId } = request.params as { shareId: string };
      const { emails } = UpdateShareRecipientsSchema.parse(request.body);

      const share = await this.shareService.addRecipients(shareId, userId, emails);
      return reply.send({ share });
    } catch (error: any) {
      if (error.message === "Share not found") {
        return reply.status(404).send({ error: error.message });
      }
      if (error.message === "Unauthorized to update this share") {
        return reply.status(401).send({ error: error.message });
      }
      return reply.status(400).send({ error: error.message });
    }
  }

  async removeRecipients(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { shareId } = request.params as { shareId: string };
      const { emails } = UpdateShareRecipientsSchema.parse(request.body);

      const share = await this.shareService.removeRecipients(shareId, userId, emails);
      return reply.send({ share });
    } catch (error: any) {
      if (error.message === "Share not found") {
        return reply.status(404).send({ error: error.message });
      }
      if (error.message === "Unauthorized to update this share") {
        return reply.status(401).send({ error: error.message });
      }
      return reply.status(400).send({ error: error.message });
    }
  }

  async createOrUpdateAlias(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { shareId } = request.params as { shareId: string };
      const { alias } = request.body as { alias: string };
      const userId = (request as any).user.userId;

      const result = await this.shareService.createOrUpdateAlias(shareId, alias, userId);
      return reply.send({ alias: result });
    } catch (error: any) {
      return this.sendChangeError(reply, error);
    }
  }

  async getShareByAlias(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { alias } = request.params as { alias: string };
      const password = getSharePassword(request);

      const caller = await callerOf(request);
      const share = await this.shareService.getShareByAlias(alias, password, caller, (opened) =>
        hasOpenedShare(request, opened)
      );
      await grantShareDownload(request, reply, share.id);
      await recordVisitorActivity(request, {
        action: "share.opened",
        ownerId: share.creatorId,
        subject: share.name,
        subjectId: share.id,
        ...(await groupActor(caller, share)),
      });
      return reply.send({ share: VisitorShareSchema.parse(share) });
    } catch (error: any) {
      if (error instanceof GroupRefusal) return sendGroupRefusal(reply, error.verdict);
      if (error.message === "Invalid password") {
        await this.recordWrongPassword(request, { alias: { alias: (request.params as { alias: string }).alias } });
      }
      return this.sendOpenError(reply, error);
    }
  }

  async notifyRecipients(request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
      const userId = (request as any).user?.userId;
      if (!userId) {
        return reply.status(401).send({ error: "Unauthorized: a valid token is required to access this resource." });
      }

      const { shareId } = request.params as { shareId: string };
      const { emails } = request.body as { emails?: string[] };

      const result = await this.shareService.notifyRecipients(shareId, userId, emails);
      return reply.send(result);
    } catch (error: any) {
      if (error.message === "Share not found") {
        return reply.status(404).send({ error: error.message });
      }
      if (error.message === "Unauthorized to access this share") {
        return reply.status(401).send({ error: error.message });
      }
      if (error.message === NO_MAIL_SENT) {
        return reply.status(502).send({ error: error.message });
      }
      return reply.status(400).send({ error: error.message });
    }
  }

  async getShareMetadataByAlias(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { alias } = request.params as { alias: string };
      const metadata = await this.shareService.getShareMetadataByAlias(alias);
      return reply.send(metadata);
    } catch (error: any) {
      if (error.message === "Share not found") {
        return reply.status(404).send({ error: error.message });
      }
      return reply.status(400).send({ error: error.message });
    }
  }
}
