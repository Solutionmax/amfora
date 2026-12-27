/**
 * Whether this is an https site. The same rule as the secure cookies of the server: an explicit
 * SECURE_SITE wins, without it an APP_URL that starts with https:// is a secure site. Read for
 * every answer, because the image is built long before anyone sets these.
 */
function isSecureSite(): boolean {
  const { SECURE_SITE, APP_URL } = process.env;
  if (SECURE_SITE === "true" || SECURE_SITE === "false") return SECURE_SITE === "true";
  return (APP_URL ?? "").trim().toLowerCase().startsWith("https://");
}

/** No plugins and no other base address, everywhere. */
const BASE_POLICY = ["object-src 'none'", "base-uri 'self'"];

/** Only an embed (/e/...) may be framed by another site: that is what it is for. */
const framing = (pathname: string) => (pathname.startsWith("/e/") ? [] : ["frame-ancestors 'self'"]);

/** What a page may run: the scripts of this build, and inline scripts that carry the nonce of this answer. */
function scripts(nonce: string): string {
  const development = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""; // hot reloading needs it
  return `script-src 'self' 'nonce-${nonce}'${development}`;
}

export function contentSecurityPolicy(pathname: string, nonce?: string): string {
  return [...(nonce ? [scripts(nonce)] : []), ...BASE_POLICY, ...framing(pathname)].join("; ");
}

/**
 * Only for this host: Amfora cannot know whether the other names under the domain have https.
 * A browser ignores this header on plain http, so an address on the local network keeps working.
 */
export function transportSecurity(): string | null {
  return isSecureSite() ? "max-age=31536000" : null;
}
