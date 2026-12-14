import type { FastifyRequest } from "fastify";

import { CAPIO } from "../api-key/client";
import { apiKeyCallers, apiKeyRequests } from "../auth/session";

/**
 * Whether a delete leaves the file where it is. Capio deletes a capture once its link has ended;
 * the owner can ask to keep it. Capio is then told the file is gone, so it stops asking, and the
 * file stays. The owner deleting it in the browser is never held back.
 */
export function keepsOnDelete(file: { keepAfterLink: boolean }, viaApiKey: boolean): boolean {
  return file.keepAfterLink && viaApiKey;
}

export const isApiKeyRequest = (request: FastifyRequest) => apiKeyRequests.has(request);

/** "capio" with the name of the key, when the request presented itself as Capio. */
export function capioSourceOf(request: FastifyRequest): { source: string; sourceLabel: string } | null {
  const caller = apiKeyCallers.get(request);
  return caller?.client === CAPIO ? { source: CAPIO, sourceLabel: caller.keyName } : null;
}
