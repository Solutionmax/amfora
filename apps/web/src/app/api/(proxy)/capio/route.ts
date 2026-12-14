import { NextRequest } from "next/server";

import { forwardJson } from "@/lib/proxy-json";

/** Only a whole number for how many captures to show; anything else is dropped here. */
const LIMIT = /^\d{1,3}$/;

export async function GET(req: NextRequest) {
  const limit = req.nextUrl.searchParams.get("limit");
  return forwardJson(req, `/capio${limit && LIMIT.test(limit) ? `?limit=${limit}` : ""}`);
}
