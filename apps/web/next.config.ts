import { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

/**
 * Hosts whose images may be optimised by Next. Empty by default: the app serves its own
 * assets and renders the configured logo with a plain img tag, so a wildcard here would
 * only turn the image optimiser into an open proxy into the host's network.
 */
const remoteImageHosts = (process.env.IMAGE_REMOTE_HOSTS || "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

/** HSTS belongs on an HTTPS deployment only, so it follows the existing SECURE_SITE flag. */
const isSecureSite = process.env.SECURE_SITE === "true";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  ...(isSecureSite ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

/**
 * An embed link opened as a page in a browser shows the file on a page of its own. Every
 * other request for the same address keeps getting the file itself: an image or video tag
 * on another site, a link preview, a script, a browser too old to say what it wants, and
 * any address that asks for the file with ?raw=1. The second rule is the app's own router
 * refreshing that page.
 */
const embedPageRewrites = [
  { type: "header" as const, key: "sec-fetch-dest", value: "document" },
  { type: "header" as const, key: "rsc", value: "1" },
].map((asksForPage) => ({
  source: "/e/:id",
  has: [asksForPage],
  missing: [{ type: "query" as const, key: "raw" }],
  destination: "/e/:id/view",
}));

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  images: {
    remotePatterns: remoteImageHosts.flatMap((hostname) => [
      { protocol: "https" as const, hostname },
      { protocol: "http" as const, hostname },
    ]),
  },
  serverExternalPackages: [],
  experimental: {
    serverActions: {
      bodySizeLimit: `${process.env.WEB_BODY_LIMIT_MB || 32}mb` as `${number}mb`,
    },
  },
  async headers() {
    return [
      {
        // Everything except the embed endpoint, which needs its own framing rules below.
        source: "/((?!e/).*)",
        headers: securityHeaders,
      },
      {
        // The embed endpoint exists to be put in someone else's page, so it stays framable.
        // It answers a browser tab with a page and everything else with the file, so a cache
        // must keep the two apart.
        source: "/e/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Vary", value: "Sec-Fetch-Dest" },
        ],
      },
    ];
  },
  async redirects() {
    // The bare address goes straight on, without a page that only decides where to go. The
    // cookie is only a hint: a session that ran out still reaches the sign in from the dashboard.
    return [
      { source: "/", has: [{ type: "cookie", key: "token" }], destination: "/dashboard", permanent: false },
      { source: "/", missing: [{ type: "cookie", key: "token" }], destination: "/login", permanent: false },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: embedPageRewrites,
      afterFiles: [],
      fallback: [],
    };
  },
};

const withNextIntl = createNextIntlPlugin();
export default withNextIntl(nextConfig);
