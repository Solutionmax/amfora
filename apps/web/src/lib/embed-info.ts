import type { EmbedInfo, EmbedKind } from "@/http/endpoints/files/types";

const KINDS: EmbedKind[] = ["image", "video", "audio"];

const dateOrNull = (value: unknown) => (typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null);

/** The API's answer about an embeddable file, or null when it is not the shape the page can show. */
export function parseEmbedInfo(value: unknown): EmbedInfo | null {
  if (!value || typeof value !== "object") return null;
  const { name, size, kind, sharedAt, expiresAt } = value as Record<string, unknown>;
  if (typeof name !== "string" || !name) return null;
  if (typeof size !== "number" || !Number.isFinite(size) || size < 0) return null;
  if (!KINDS.includes(kind as EmbedKind)) return null;
  return { name, size, kind: kind as EmbedKind, sharedAt: dateOrNull(sharedAt), expiresAt: dateOrNull(expiresAt) };
}

/** "0:04", "12:30" or "1:02:05" for the length of a video or a recording; "" when it is not known. */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}
