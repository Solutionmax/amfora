import { NextRequest, NextResponse } from "next/server";

import { pathSegment } from "@/lib/path-segment";
import { clientAddressHeaders } from "@/lib/share-password";

const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3333";

/** What the API says about the file that a browser needs: the length and range make skipping possible. */
const PASSED_ON = [
  "content-type",
  "content-disposition",
  "content-security-policy",
  "content-length",
  "content-range",
  "accept-ranges",
  "cache-control",
];

/**
 * Short public embed endpoint: /e/{id}
 * No authentication required
 * Only works for media files (images, videos, audio)
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const range = req.headers.get("range");

  try {
    const apiRes = await fetch(`${API_BASE_URL}/embed/${pathSegment(id)}`, {
      headers: { ...clientAddressHeaders(req.headers), ...(range ? { range } : {}) },
      cache: "no-store",
      redirect: "manual",
      // A visitor who leaves halfway a video also ends the reading from storage.
      signal: req.signal,
    });

    const headers = new Headers({ "X-Content-Type-Options": "nosniff" });
    for (const name of PASSED_ON) {
      const value = apiRes.headers.get(name);
      if (value) headers.set(name, value);
    }
    // Passed on as a stream: a large video never sits in memory as a whole.
    return new NextResponse(apiRes.body, { status: apiRes.status, headers });
  } catch (error) {
    if (!req.signal.aborted) console.error("Error proxying embed request:", error);
    return NextResponse.json({ error: "Failed to fetch file" }, { status: 500 });
  }
}
