import { secretHash } from "./session";

const HASHED = "sha256:";

/** What the database keeps of the secret in a reset or invite link: a hash, so a copy of it opens nothing. */
export const storedToken = (token: string) => HASHED + secretHash(token);

/**
 * The stored values a token from a link can have. A link that went out before tokens were hashed
 * is stored as it is; what looks like a stored hash is never taken as such a token.
 */
export const storedForms = (token: string) =>
  token.startsWith(HASHED) ? [storedToken(token)] : [storedToken(token), token];
