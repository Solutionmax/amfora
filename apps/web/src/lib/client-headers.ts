/**
 * Headers in which a tool says what it is: Capio sends its name and version, and maybe the
 * computer. The server turns them into a label on the key and nothing more. They are the
 * caller's own text, so only their start is passed on.
 */
const CLIENT_HEADERS = { "user-agent": 256, "x-capio-device": 200 } as const;

/** The headers above, cut to length, for a request on to the API. */
export function clientHeaders(headers: Headers): Record<string, string> {
  const passed: Record<string, string> = {};
  for (const [name, maxLength] of Object.entries(CLIENT_HEADERS)) {
    const value = headers.get(name);
    if (value) passed[name] = value.slice(0, maxLength);
  }
  return passed;
}
