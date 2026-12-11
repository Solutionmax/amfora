/** The part of a queued upload the Max files check needs. */
export interface QueuedUpload {
  file: File;
  status: string;
}

/**
 * Whether sending `file` would go past the Max files of a receive link.
 * The upload queue already holds the file, so it counts once: the files queued before it that
 * still go out, the file itself, and the files the link already holds.
 */
export function exceedsMaxFiles(input: {
  file: File;
  queue: QueuedUpload[];
  alreadyReceived: number;
  maxFiles: number;
}): boolean {
  const { file, queue, alreadyReceived, maxFiles } = input;
  const position = queue.findIndex((upload) => upload.file === file);
  const ahead = position === -1 ? queue : queue.slice(0, position);
  const stillGoing = ahead.filter((upload) => upload.status !== "error" && upload.status !== "cancelled").length;
  return alreadyReceived + stillGoing + 1 > maxFiles;
}
