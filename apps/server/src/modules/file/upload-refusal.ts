import { RefusedError } from "../../shared/refused";

type Refusal = { status: 400 | 403; body: { error: string; code: string } };

const UPLOAD_ENDED = "This upload has ended. Start it again.";

/** What storage says about a large upload that the uploader can do something about, by the name of its error. */
const STORAGE_REFUSALS: Readonly<Record<string, string>> = {
  NoSuchUpload: UPLOAD_ENDED,
  InvalidPart: "A part of the file is missing or has changed. Start the upload again.",
  InvalidPartOrder: "The parts of the file are not in order.",
  EntityTooSmall: "A part of the file is too small. Only the last one may be under 5 MB.",
};

/** The upload is not there any more, was never there, or belongs to somebody else. */
export const uploadEnded = () => new RefusedError(UPLOAD_ENDED);

/**
 * Asking for an upload grant can fail for a reason the uploader can act on: the quota is full,
 * the file is too large, the account was switched off. Those are answered with the reason;
 * everything else stays an internal error without detail.
 */
export function uploadRefusal(error: unknown): Refusal | null {
  if (!(error instanceof Error)) return null;
  if (error.message.startsWith("Insufficient storage space"))
    return { status: 400, body: { error: error.message, code: "insufficientStorage" } };
  if (error.message.startsWith("File size exceeds"))
    return { status: 400, body: { error: error.message, code: "fileSizeExceeded" } };
  if (error.message === "Account is inactive")
    return { status: 403, body: { error: error.message, code: "accountInactive" } };
  const reason = error instanceof RefusedError ? error.message : STORAGE_REFUSALS[error.name];
  return reason ? { status: 400, body: { error: reason, code: "refused" } } : null;
}

/**
 * The answer when a file that is in storage could not be registered. A clear no is a 4xx with the reason.
 * Everything else is a 500: the bytes are still there, so the uploader only has to ask again.
 */
export function registerFailure(error: unknown): { status: number; error: string } {
  const refusal = uploadRefusal(error);
  if (refusal) return { status: refusal.status, error: refusal.body.error };
  const { name, message, statusCode = 0 } = error as Error & { statusCode?: number };
  if (name === "ZodError") return { status: 400, error: message };
  if (statusCode >= 400 && statusCode < 500) return { status: statusCode, error: message };
  return { status: 500, error: "The file could not be saved. Please try again in a moment." };
}
