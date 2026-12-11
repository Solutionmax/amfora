import { headers } from "next/headers";

import { firstForwardedValue, forwardedProtocol } from "./forwarded-headers";

/** The address this request came in on, as the visitor sees it: for absolute URLs in page metadata. */
export async function requestBaseUrl(): Promise<string> {
  const headersList = await headers();
  const protocol = forwardedProtocol(headersList.get("x-forwarded-proto"), "http");
  const host = firstForwardedValue(headersList.get("x-forwarded-host")) || headersList.get("host") || "localhost:3000";
  return `${protocol}://${host}`;
}
