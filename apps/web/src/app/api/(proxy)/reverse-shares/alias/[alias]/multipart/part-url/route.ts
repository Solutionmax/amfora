import { NextRequest, NextResponse } from "next/server";

import { pathSegment } from "@/lib/path-segment";
import { clientAddressHeaders, SHARE_PASSWORD_HEADER } from "@/lib/share-password";

const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3333";

export async function GET(req: NextRequest, { params }: { params: Promise<{ alias: string }> }) {
  const password = req.headers.get(SHARE_PASSWORD_HEADER);
  const { searchParams } = new URL(req.url);
  const { alias } = await params;

  const url = new URL(`${API_BASE_URL}/reverse-shares/alias/${pathSegment(alias)}/multipart/part-url`);
  for (const key of ["uploadId", "objectName", "partNumber"]) {
    const value = searchParams.get(key);
    if (value !== null) url.searchParams.set(key, value);
  }

  const apiRes = await fetch(url.toString(), {
    method: "GET",
    headers: {
      ...(password ? { [SHARE_PASSWORD_HEADER]: password } : {}),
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

  return res;
}
