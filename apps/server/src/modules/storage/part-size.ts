const MIN_PART_SIZE = 5 * 1024 * 1024;
const MAX_PARTS = 10_000;

/**
 * The size of every part but the last. The same rule as the upload page (useUppyUpload): 5 MB, and more
 * only for a file that would need too many parts. Not a choice of the visitor: parts cut in different
 * sizes could add up to more than the file.
 */
export const partSizeOf = (size: number) => Math.max(MIN_PART_SIZE, Math.ceil(size / MAX_PARTS));

/** The length of one part of a file of this size, or null when the file has no such part. */
export function partLength(size: number, partNumber: number): number | null {
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > MAX_PARTS) return null;
  const partSize = partSizeOf(size);
  const left = size - (partNumber - 1) * partSize;
  return left > 0 ? Math.min(left, partSize) : null;
}
