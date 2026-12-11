import { cache } from "react";
import { headers } from "next/headers";

import type { EmbedInfo } from "@/http/endpoints/files/types";
import { parseEmbedInfo } from "./embed-info";
import { isProxyId } from "./proxy-json";
import { clientAddressHeaders } from "./share-password";

const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3333";

/** The answers with which the API says "this file is not for you": gone, not shared, not media, held by the scan. */
const REFUSALS = [400, 403, 404, 423];

/**
 * What the page around an embedded file shows about it, or null when the file is gone or may
 * not be embedded. Asked once per request, however many parts of the page want it. Anything
 * else the API answers is a failure and is thrown, so an outage never reads as "file gone".
 */
export const fetchEmbedInfo = cache(async (id: string): Promise<EmbedInfo | null> => {
  if (!isProxyId(id)) return null;

  const response = await fetch(`${API_BASE_URL}/embed/${id}/info`, {
    cache: "no-store",
    headers: clientAddressHeaders(await headers()),
  });
  if (REFUSALS.includes(response.status)) return null;
  if (!response.ok) throw new Error(`Embed info answered ${response.status}`);

  return parseEmbedInfo(await response.json());
});
