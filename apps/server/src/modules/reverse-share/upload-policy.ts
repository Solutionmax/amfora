import { RefusedError } from "../../shared/refused";

export function assertUploadGrant(
  grant: { reverseShareId: string; expiresAt: Date; consumed: boolean; uploadId: string | null } | null,
  reverseShareId: string,
  uploadId?: string
) {
  if (
    !grant ||
    grant.reverseShareId !== reverseShareId ||
    grant.consumed ||
    grant.expiresAt <= new Date() ||
    (uploadId !== undefined && grant.uploadId !== uploadId)
  )
    throw new RefusedError("Invalid or expired upload authorization");
}

/**
 * Whether an upload may be registered under this name. The upload page sends a name in two parts
 * and gives a file without an extension its whole name as extension: README comes as README.README.
 */
export function isGrantedName(granted: string, name: string): boolean {
  return granted === name || (!name.includes(".") && granted === `${name}.${name}`);
}

/** The id in the name an upload was given, or nothing for any other name. */
export const uploadIdOf = (objectName: string) => /^pending-reverse\/[^/]+\/([0-9a-f-]{36})$/.exec(objectName)?.[1];

export function assertUploadedFile(
  share: {
    maxFileSize: bigint | null;
    allowedFileTypes: string | null;
    nameFieldRequired: string;
    emailFieldRequired: string;
  },
  file: { name: string; extension: string; size: number; uploaderName?: string; uploaderEmail?: string },
  actualSize: number
) {
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || actualSize !== file.size)
    throw new RefusedError("Stored file size does not match upload");
  if (share.maxFileSize && BigInt(actualSize) > share.maxFileSize) throw new RefusedError("File size exceeds limit");
  const extension = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
  const sent = file.extension.replace(/^\./, "").toLowerCase();
  if (extension !== sent && !(extension === "" && sent === file.name.toLowerCase()))
    throw new RefusedError("File extension does not match filename");
  if (
    share.allowedFileTypes &&
    !share.allowedFileTypes
      .split(",")
      .map((x) => x.trim().replace(/^\./, "").toLowerCase())
      .includes(extension)
  )
    throw new RefusedError("File type not allowed");
  if (share.nameFieldRequired === "REQUIRED" && !file.uploaderName?.trim())
    throw new RefusedError("Uploader name is required");
  if (share.emailFieldRequired === "REQUIRED" && !file.uploaderEmail?.trim())
    throw new RefusedError("Uploader email is required");
}
