import { config } from "zod";

// Zod tries to compile its checks with eval and falls back when it may not. The Content-Security-Policy does not
// allow eval (see src/lib/security-headers.ts), and the browser reports every try. So: do not try.
config({ jitless: true });
