import { FastifyInstance } from "fastify";
import { z } from "zod";

import { createAdminGuard } from "../../shared/admin-guard";
import { UpdateController, type DismissRoute, type StatusRoute } from "./controller";

const UpdateStatusSchema = z.object({
  currentVersion: z.string().nullable().describe("The running version"),
  latestVersion: z.string().nullable().describe("The newest signed release, if the check succeeded"),
  notes: z.string().describe("One line about the newest release"),
  releasedAt: z.string().describe("Release date of the newest release"),
  updateAvailable: z.boolean().describe("Whether the newest release is newer than the running one"),
  checkedAt: z.string().nullable().describe("When the check last ran"),
  checkError: z.string().nullable().describe("Why the last check failed, if it did"),
  canApply: z.boolean().describe("Whether over the air updating is installed on the host"),
  applying: z.boolean().describe("Whether an update is running right now"),
  checkEnabled: z.boolean().describe("Whether this installation checks for updates at all"),
  level: z
    .enum(["required", "recommended", "available", "none"])
    .describe("How urgent the newest release is for this installation: none when it is not behind"),
  security: z
    .object({
      level: z.enum(["required", "recommended"]).describe("required cannot wait, recommended can"),
      fixedIn: z.string().describe("The first version without the issue"),
      summary: z.string().describe("One line about the issue, from the signed manifest"),
      severity: z.enum(["critical", "high", "medium", "low"]).describe("The worst severity among the advisories"),
      advisories: z.array(
        z.object({
          id: z.string().describe("Advisory id, such as a CVE"),
          severity: z.enum(["critical", "high", "medium", "low"]),
          summary: z.string(),
        })
      ),
    })
    .nullable()
    .describe("The security block of the newest release, when this installation is still below its fixed_in"),
  updated: z
    .object({
      version: z.string().describe("The version this installation was updated to"),
      previous: z.string().nullable().describe("The version before, when known"),
      at: z.string().describe("When the new version first started"),
    })
    .nullable()
    .describe("The last update of this installation, during the days it is told"),
  notices: z
    .array(
      z.object({
        level: z.enum(["required", "recommended", "available", "updated"]),
        version: z.string(),
        dismissId: z.string().nullable().describe("What hides it; null for a required update, which cannot be hidden"),
      })
    )
    .describe("The notices for the corner of the app, top first, without the ones this administrator closed"),
});

const UpdateProgressSchema = z.object({
  stage: z
    .enum(["idle", "handover", "verifying", "backup", "pulling", "restarting", "health", "done", "failed"])
    .describe("The step in progress, or how the update ended"),
  targetVersion: z.string().nullable().describe("The version being installed"),
  currentVersion: z.string().nullable().describe("The version this server runs"),
  startedAt: z.string().nullable().describe("When the host started this update"),
  finished: z.boolean().describe("Whether the update has ended, either way"),
  ok: z.boolean().nullable().describe("True on success, false on failure, null while it runs"),
  error: z.string().nullable().describe("Why the update failed, if it did"),
});

export async function updateRoutes(app: FastifyInstance) {
  const updateController = new UpdateController();

  /**
   * Administrators only, with no first run exception: these routes reveal an outbound
   * call and can ask the host to restart the stack, so an installation that has not
   * been set up yet must not expose them either.
   */
  const adminOnly = createAdminGuard();

  app.get<StatusRoute>(
    "/update/status",
    {
      preValidation: adminOnly,
      schema: {
        tags: ["Update"],
        operationId: "getUpdateStatus",
        summary: "Get update status",
        description: "Reports the running version and the newest signed release, if update checking is enabled",
        querystring: z.object({
          refresh: z
            .string()
            .optional()
            .describe("Set to true to check the update host now instead of using the cache"),
        }),
        response: {
          200: UpdateStatusSchema,
          401: z.object({ error: z.string() }),
          403: z.object({ error: z.string() }),
          500: z.object({ error: z.string() }),
        },
      },
    },
    updateController.getStatus.bind(updateController)
  );

  app.get(
    "/update/progress",
    {
      preValidation: adminOnly,
      schema: {
        tags: ["Update"],
        operationId: "getUpdateProgress",
        summary: "Get update progress",
        description: "Reports how far the most recently requested update has come, read from the host's update log",
        response: {
          200: UpdateProgressSchema,
          401: z.object({ error: z.string() }),
          403: z.object({ error: z.string() }),
          500: z.object({ error: z.string() }),
        },
      },
    },
    updateController.getProgress.bind(updateController)
  );

  app.post(
    "/update/apply",
    {
      preValidation: adminOnly,
      schema: {
        tags: ["Update"],
        operationId: "applyUpdate",
        summary: "Apply the available update",
        description:
          "Asks the host to pull the signed release and restart. Requires the host side to be installed; the container never runs Docker itself.",
        response: {
          200: z.object({ message: z.string() }),
          401: z.object({ error: z.string() }),
          403: z.object({ error: z.string() }),
          409: z.object({ error: z.string() }),
          500: z.object({ error: z.string() }),
        },
      },
    },
    updateController.apply.bind(updateController)
  );

  app.post<DismissRoute>(
    "/update/notices/dismiss",
    {
      preValidation: adminOnly,
      schema: {
        tags: ["Update"],
        operationId: "dismissUpdateNotice",
        summary: "Hide an update notice",
        description:
          "Hides a notice in the corner of the app for the administrator asking, until the next release. A required security update cannot be hidden.",
        body: z.object({
          id: z.string().min(1).max(80).describe("The dismissId of the notice, such as update.recommended.2.6.1"),
        }),
        response: {
          200: z.object({ id: z.string() }),
          400: z.object({ error: z.string() }),
          401: z.object({ error: z.string() }),
          403: z.object({ error: z.string() }),
          409: z.object({ error: z.string() }),
          500: z.object({ error: z.string() }),
        },
      },
    },
    updateController.dismissNotice.bind(updateController)
  );
}
