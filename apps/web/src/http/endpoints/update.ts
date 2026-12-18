import type { AxiosResponse } from "axios";

import apiInstance from "@/config/api";

/** How urgent the newest release is for this installation, as the server decides it. */
export type UpdateLevel = "required" | "recommended" | "available";
/** A notice in the corner: an update level, or "updated" for a recent update of this installation. */
export type NoticeLevel = UpdateLevel | "updated";
export type Severity = "critical" | "high" | "medium" | "low";

export interface CornerNotice {
  level: NoticeLevel;
  version: string;
  /** What hides it for this administrator; null for a required update, which cannot be hidden. */
  dismissId: string | null;
}

export interface UpdateStatus {
  currentVersion: string | null;
  latestVersion: string | null;
  notes: string;
  releasedAt: string;
  updateAvailable: boolean;
  checkedAt: string | null;
  checkError: string | null;
  canApply: boolean;
  applying: boolean;
  checkEnabled: boolean;
  // The four fields below came with 2.6.0; a server from before leaves them out.
  /** How urgent the newest release is for this installation; none when it is not behind. */
  level?: UpdateLevel | "none";
  /** The security block of the newest release, when this installation is still below its fixed_in. */
  security?: {
    level: "required" | "recommended";
    fixedIn: string;
    summary: string;
    severity: Severity;
    advisories: { id: string; severity: Severity; summary: string }[];
  } | null;
  /** The last update of this installation, during the days it is told. */
  updated?: { version: string; previous: string | null; at: string } | null;
  /** The corner notices for this administrator, top first, without the ones they closed. */
  notices?: CornerNotice[];
}

export const getUpdateStatus = (refresh = false): Promise<AxiosResponse<UpdateStatus>> =>
  apiInstance.get(`/api/update/status${refresh ? "?refresh=true" : ""}`);

/** Hides a corner notice for this administrator until the next release. */
export const dismissUpdateNotice = (id: string): Promise<AxiosResponse<{ id: string }>> =>
  apiInstance.post("/api/update/notices/dismiss", { id });

export const applyUpdate = (): Promise<AxiosResponse<{ message: string }>> => apiInstance.post("/api/update/apply");

/** Short timeout: while the container is recreated nothing answers, and the dialog polls again. */
const PROGRESS_TIMEOUT_MS = 5000;

export const getUpdateProgress = (): Promise<AxiosResponse<unknown>> =>
  apiInstance.get("/api/update/progress", {
    timeout: PROGRESS_TIMEOUT_MS,
    headers: { "Cache-Control": "no-store" },
    // Every status is an answer here; the dialog decides what it means.
    validateStatus: () => true,
  });
