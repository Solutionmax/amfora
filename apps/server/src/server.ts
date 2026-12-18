import * as fs from "fs/promises";
import crypto from "node:crypto";
import fastifyMultipart from "@fastify/multipart";

import { buildApp } from "./app";
import { directoriesConfig } from "./config/directories.config";
import { startActivityJobs } from "./modules/activity/jobs";
import { flushScanAnnouncements, startScanning } from "./modules/scan/queue";
import { startStorageCleanupJobs } from "./modules/storage/cleanup";
import { sealLegacyWorkspaceObjects } from "./modules/storage/seal-legacy";
import { startTrashJobs } from "./modules/trash/jobs";
import { requirementFromServer } from "./modules/two-factor/second-step";
import { readCurrentVersion } from "./modules/update/current-version";
import { recordVersionStart } from "./modules/update/notice-store";
import { registerRoutes } from "./routes";

if (typeof globalThis.crypto === "undefined") {
  globalThis.crypto = crypto.webcrypto as any;
}

if (typeof global.crypto === "undefined") {
  (global as any).crypto = crypto.webcrypto;
}

async function ensureDirectories() {
  const dirsToCreate = [
    { path: directoriesConfig.uploads, name: "uploads" },
    { path: directoriesConfig.tempUploads, name: "temp-uploads" },
    { path: directoriesConfig.branding, name: "branding" },
  ];

  for (const dir of dirsToCreate) {
    try {
      await fs.access(dir.path);
    } catch {
      await fs.mkdir(dir.path, { recursive: true });
      console.log(`📁 Created ${dir.name} directory: ${dir.path}`);
    }
  }
}

async function startServer() {
  const app = await buildApp();

  await ensureDirectories();
  const { isInternalStorage, isExternalS3 } = await import("./config/storage.config.js");
  const { runAutoMigration } = await import("./scripts/migrate-filesystem-to-s3.js");
  await runAutoMigration();
  await sealLegacyWorkspaceObjects();
  // The first start on a newer version is when an update finished. Not being able to note it
  // costs the "Updated" notice, never the start.
  await recordVersionStart(readCurrentVersion()).catch((error) =>
    console.error("Could not note the running version:", error)
  );

  await app.register(fastifyMultipart, {
    limits: {
      fieldNameSize: 100,
      fieldSize: 1024 * 1024,
      fields: 10,
      // Only the logo and avatar endpoints post a file through the API; real uploads go
      // straight to storage with a presigned URL and never pass through here.
      fileSize: Number(process.env.API_MULTIPART_LIMIT_MB || 32) * 1024 * 1024,
      files: 1,
      headerPairs: 2000,
    },
  });

  registerRoutes(app);
  requirementFromServer(); // warns once at start when TWO_FACTOR_REQUIRED is set to something unusable

  if (isInternalStorage) {
    console.log("📦 Using internal storage (auto-configured)");
  } else if (isExternalS3) {
    console.log("📦 Using external S3 storage (AWS/S3-compatible)");
  } else {
    console.log("⚠️  WARNING: Storage not configured! Storage may not work.");
  }

  const port = Number(process.env.API_PORT) || 3333;
  await app.listen({
    port,
    host: process.env.API_HOST || "127.0.0.1",
  });

  console.log(`Amfora server running on port ${port}`);
  startActivityJobs();
  startTrashJobs();
  startStorageCleanupJobs();
  await startScanning(); // picks up what was still pending; does nothing without CLAMAV_HOST

  // Cleanup on shutdown
  const shutDown = () => void flushScanAnnouncements().finally(() => process.exit(0));
  process.on("SIGINT", shutDown);
  process.on("SIGTERM", shutDown);
}

startServer().catch((err) => {
  console.error("Error starting server:", err);
  process.exit(1);
});
