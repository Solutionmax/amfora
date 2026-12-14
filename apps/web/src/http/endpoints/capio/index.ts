import apiInstance from "@/config/api";

/** A key Amfora recognised as Capio. */
export interface CapioKey {
  id: string;
  name: string;
  prefix: string;
  scope: string;
  version: string | null;
  platform: string | null;
  /** The computer, when Capio sends its name. */
  device: string | null;
  clientSeenAt: string | null;
  lastUsedAt: string | null;
}

/** The newest share a capture is in. */
export interface CaptureLink {
  shareId: string;
  alias: string | null;
  createdAt: string;
  expiration: string | null;
  views: number;
  hasPassword: boolean;
}

export interface Capture {
  id: string;
  name: string;
  extension: string;
  /** Bytes. */
  size: string;
  objectName: string;
  createdAt: string;
  /** The name of the key it came with. */
  sourceLabel: string | null;
  keepAfterLink: boolean;
  folderId: string | null;
  link: CaptureLink | null;
}

export interface CapioOverview {
  keys: CapioKey[];
  captures: Capture[];
  totals: { count: number; bytes: string; openLinks: number };
}

export interface CapioStatus {
  connected: boolean;
  captures: number;
}

export const getCapioStatus = async (): Promise<CapioStatus> => (await apiInstance.get("/api/capio/status")).data;

/** `limit`: the newest few only; the totals always count everything. */
export const getCapioOverview = async (limit?: number): Promise<CapioOverview> =>
  (await apiInstance.get("/api/capio", { params: limit ? { limit } : undefined })).data;

/** Keep a capture after its link ends (Capio is then told it is deleted), or undo that. */
export const setKeepAfterLink = async (
  fileId: string,
  keep: boolean
): Promise<{ file: { id: string; keepAfterLink: boolean } }> =>
  (await apiInstance.put(`/api/files/${encodeURIComponent(fileId)}/keep`, { keep })).data;
