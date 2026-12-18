import { FastifyReply, FastifyRequest } from "fastify";

import { readCurrentVersion } from "./current-version";
import { checkDismissId, cornerNotices, dismissId } from "./notice";
import { dismissedNotices, dismissNotice, recentUpdate } from "./notice-store";
import { UpdateService, UpdateStatus } from "./service";

const currentVersion = readCurrentVersion();
const updateService = new UpdateService(currentVersion);

/** What the routes carry, as their zod schemas in routes.ts check it. */
export interface StatusRoute {
  Querystring: { refresh?: string };
}
export interface DismissRoute {
  Body: { id: string };
}

/** The administrator asking, from the token the admin guard checked; null when it names nobody. */
function userIdOf(request: FastifyRequest): string | null {
  const userId = (request.user as { userId?: unknown } | undefined)?.userId;
  return typeof userId === "string" && userId.length > 0 ? userId : null;
}

/** What the corner can show right now: the recent update, the waiting release, and the ids that hide them. */
async function offeredNotices(status: UpdateStatus) {
  const updated = await recentUpdate(currentVersion);
  const update =
    status.level !== "none" && status.latestVersion ? { level: status.level, version: status.latestVersion } : null;
  const ids = [
    ...(updated ? [dismissId("updated", updated.version)] : []),
    ...(update ? [dismissId(update.level, update.version)] : []),
  ].filter((id): id is string => id !== null);

  return { updated, update, ids };
}

/** The status as one administrator sees it: the recent update and the corner notices they have not closed. */
async function withNotices(status: UpdateStatus, userId: string) {
  const { updated, update, ids } = await offeredNotices(status);
  const dismissed = await dismissedNotices(userId, ids);

  return {
    ...status,
    updated: updated ? { version: updated.version, previous: updated.previous, at: updated.at.toISOString() } : null,
    notices: cornerNotices({ update, updated, dismissed }),
  };
}

const NO_USER = { error: "Unauthorized." };

export class UpdateController {
  async getStatus(request: FastifyRequest<StatusRoute>, reply: FastifyReply) {
    const userId = userIdOf(request);
    if (!userId) return reply.status(401).send(NO_USER);

    try {
      const status = await updateService.getStatus({ force: request.query.refresh === "true" });
      return reply.send(await withNotices(status, userId));
    } catch (error) {
      console.error("Error reading update status:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  async getProgress(_request: FastifyRequest, reply: FastifyReply) {
    try {
      return reply.send(await updateService.getProgress());
    } catch (error) {
      console.error("Error reading update progress:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  async apply(request: FastifyRequest, reply: FastifyReply) {
    try {
      const result = await updateService.requestApply();

      if (!result.requested) {
        return reply.status(409).send({ error: result.reason ?? "the update could not be started" });
      }

      return reply.send({ message: "The host has been asked to apply the update." });
    } catch (error) {
      console.error("Error requesting an update:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }

  /** Hides a corner notice for the administrator asking, until the next release. Never a required one. */
  async dismissNotice(request: FastifyRequest<DismissRoute>, reply: FastifyReply) {
    const userId = userIdOf(request);
    if (!userId) return reply.status(401).send(NO_USER);

    const { id } = request.body;
    const verdict = checkDismissId(id);

    if (verdict === "required") {
      return reply.status(409).send({ error: "A required security update cannot be hidden." });
    }
    if (verdict === "invalid") {
      return reply.status(400).send({ error: "Not an update notice." });
    }

    try {
      // Only what the corner offers now: no rows for releases that were never shown.
      const { ids } = await offeredNotices(await updateService.getStatus());
      if (!ids.includes(id)) {
        return reply.status(400).send({ error: "This notice is not shown right now." });
      }

      await dismissNotice(userId, id);
      return reply.send({ id });
    } catch (error) {
      console.error("Error hiding an update notice:", error);
      return reply.status(500).send({ error: "Internal server error." });
    }
  }
}
