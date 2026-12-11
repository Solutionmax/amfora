import { NextRequest, NextResponse } from "next/server";

import { forwardJson, isProxyId } from "@/lib/proxy-json";

/** Public: name, size and kind of a file that may be embedded. The API applies the embed rules. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isProxyId(id)) return NextResponse.json({ error: "File not found." }, { status: 404 });
  return forwardJson(req, `/embed/${id}/info`);
}
