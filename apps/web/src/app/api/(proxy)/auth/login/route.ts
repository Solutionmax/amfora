import { NextRequest, NextResponse } from "next/server";

import { getClientHeaders, trustedDeviceOf } from "@/lib/proxy-utils";
import { mutationBoundary } from "@/lib/request-boundary";
import { clientAddressHeaders } from "@/lib/share-password";

const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3333";

export async function POST(req: NextRequest) {
  const rejected = mutationBoundary(req);
  if (rejected) return rejected;
  const body = await req.text();
  const url = `${API_BASE_URL}/auth/login`;

  // Get real client IP and user agent headers
  const clientHeaders = getClientHeaders(req);
  const trustedDevice = trustedDeviceOf(req);

  const apiRes = await fetch(url, {
    method: "POST",
    headers: {
      ...clientAddressHeaders(req.headers),
      "Content-Type": "application/json",
      ...clientHeaders,
      // Only this one: an old session has no place in a new sign in.
      ...(trustedDevice ? { cookie: `trusted-device=${trustedDevice}` } : {}),
    },
    body,
    redirect: "manual",
  });

  const resBody = await apiRes.text();
  const res = new NextResponse(resBody, {
    status: apiRes.status,
    headers: {
      "Content-Type": "application/json",
    },
  });

  const setCookie = apiRes.headers.getSetCookie?.() || [];
  if (setCookie.length > 0) {
    for (const cookie of setCookie) res.headers.append("Set-Cookie", cookie);
  }

  return res;
}
