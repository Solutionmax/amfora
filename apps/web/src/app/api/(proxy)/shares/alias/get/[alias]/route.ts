import { NextRequest, NextResponse } from "next/server";

import { pathSegment } from "@/lib/path-segment";
import { clientAddressHeaders, SHARE_PASSWORD_HEADER } from "@/lib/share-password";

const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3333";

export async function GET(req: NextRequest, { params }: { params: Promise<{ alias: string }> }) {
  const sharePassword = req.headers.get(SHARE_PASSWORD_HEADER);
  const cookieHeader = req.headers.get("cookie");
  const url = new URL(req.url);
  const queryParams = url.search;
  const { alias } = await params;
  const fetchUrl = `${API_BASE_URL}/shares/alias/${pathSegment(alias)}${queryParams}`;

  const apiRes = await fetch(fetchUrl, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      ...(sharePassword ? { [SHARE_PASSWORD_HEADER]: sharePassword } : {}),
      ...clientAddressHeaders(req.headers),
      cookie: cookieHeader || "",
      ...(sharePassword ? { [SHARE_PASSWORD_HEADER]: sharePassword } : {}),
      ...clientAddressHeaders(req.headers),
    },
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
    res.headers.set("Set-Cookie", setCookie.join(","));
  }

  return res;
}
