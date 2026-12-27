/** The part of a queued upload the limits of a receive link look at. */
export interface QueuedUpload {
  file: File;
  status: string;
}

export interface ReceiveLimits {
  maxFiles: number | null;
  maxFileSize: number | null;
  allowedFileTypes: string | null;
  /** Files the link already held when the page was opened. */
  currentFileCount: number;
}

export type Refusal = "empty" | "size" | "type" | "count";

/** What comes after the last dot, or nothing for a name such as README. */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1);
}

/** The name without its extension. */
export function fileStem(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? name : name.slice(0, dot);
}

function refusalOfFile(file: File, limits: ReceiveLimits): Refusal | null {
  if (file.size === 0) return "empty";
  if (limits.maxFileSize && file.size > limits.maxFileSize) return "size";
  if (limits.allowedFileTypes) {
    const allowed = limits.allowedFileTypes.split(",").map((type) => type.trim().replace(/^\./, "").toLowerCase());
    if (!allowed.includes(fileExtension(file.name).toLowerCase())) return "type";
  }
  return null;
}

/**
 * The files of the queue that the link does not take, with the reason. Files that were sent or are
 * on their way hold a place, then the waiting ones in the order of the queue. A file that is refused
 * or failed holds none, so it never keeps a good one out.
 */
export function refusedFiles(queue: QueuedUpload[], limits: ReceiveLimits): Map<File, Refusal> {
  const refused = new Map<File, Refusal>();
  let taken =
    limits.currentFileCount + queue.filter(({ status }) => status === "success" || status === "uploading").length;

  for (const { file, status } of queue) {
    if (status !== "pending" && status !== "error") continue;
    const refusal = refusalOfFile(file, limits) ?? (limits.maxFiles && taken >= limits.maxFiles ? "count" : null);
    if (refusal) refused.set(file, refusal);
    else if (status === "pending") taken += 1;
  }
  return refused;
}
