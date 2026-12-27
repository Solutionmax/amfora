import { NextRequest, NextResponse } from "next/server";

import { mutationBoundary } from "./lib/request-boundary";
import { contentSecurityPolicy, transportSecurity } from "./lib/security-headers";

/** A page gets a new nonce every time. Next reads it from the policy on the request, the layout from x-nonce. */
function page(request: NextRequest, pathname: string): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(pathname, nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

function api(request: NextRequest, pathname: string): NextResponse {
  const response = mutationBoundary(request) ?? NextResponse.next();
  response.headers.set("Content-Security-Policy", contentSecurityPolicy(pathname));
  return response;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = pathname.startsWith("/api/") ? api(request, pathname) : page(request, pathname);
  const transport = transportSecurity();
  if (transport) response.headers.set("Strict-Transport-Security", transport);
  return response;
}

// Everything except the files of the build, which need none of this.
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
