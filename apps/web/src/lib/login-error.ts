/** Sign in refusals of the server that have their own translated text, by the server's words. */
const LOGIN_ERROR_KEYS: Record<string, string> = {
  "Invalid credentials": "errors.invalidCredentials",
};

/** The message key for what the server said when it refused a sign in. */
export function loginErrorKey(serverError: string): string {
  return LOGIN_ERROR_KEYS[serverError] ?? `errors.${serverError}`;
}
