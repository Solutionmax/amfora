export type ApiKeyScope = "read" | "full";

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  scope: ApiKeyScope;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  /** The app that presented itself with this key ("capio"). A label only; absent on old servers. */
  client?: string | null;
  clientVersion?: string | null;
  clientPlatform?: string | null;
  /** The computer, when the app sends its name. */
  clientDevice?: string | null;
  /** When the app was first seen with this key. */
  clientSeenAt?: string | null;
}

export interface CreateApiKeyRequest {
  name: string;
  scope: ApiKeyScope;
  /** Left out for a key that never expires. */
  expiresInDays?: number;
}

export interface CreateApiKeyResponse {
  apiKey: ApiKey;
  /** The key itself. The server returns it only here. */
  token: string;
}
