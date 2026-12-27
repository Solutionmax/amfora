import axios from "axios";

/** What the server says at sign in that has its own translated text, by the server's words. */
const LOGIN_ERROR_KEYS: Record<string, string> = {
  "Invalid credentials": "errors.invalidCredentials",
  "Account is inactive. Please contact an administrator.": "auth.errors.account_inactive",
  "Too many failed attempts. Please try again later.": "errors.accountLocked",
  "This code was used before. Wait for the next one.": "errors.codeUsed",
  "Login challenge is invalid or expired": "errors.signInExpired",
};

/** The message key for what the server said when it refused a sign in. */
export function loginErrorKey(serverError: string): string {
  return LOGIN_ERROR_KEYS[serverError] ?? `errors.${serverError}`;
}

type Translator = { (key: string): string; has(key: string): boolean };

/** What to show for a refused proof (password or code): translated when known, else what the server said. */
export function loginErrorText(t: Translator, error: unknown, fallback: string): string {
  const words = axios.isAxiosError(error) ? error.response?.data?.error : null;
  if (!words) return fallback;
  const key = loginErrorKey(String(words));
  return t.has(key) ? t(key) : String(words);
}

const NOTICES = [
  "oauth_error",
  "registration_disabled",
  "provider_disabled",
  "state_expired",
  "account_inactive",
  "email_in_use",
  "no_email",
];

/**
 * The text for the code in the address of the sign in page, after a failed sign in through a
 * provider. Anybody can write such an address, so only texts of our own are ever shown.
 */
export function signInNotice(t: Translator, code: string): string {
  return t(`auth.errors.${NOTICES.includes(code) ? code : "auth_failed"}`);
}
