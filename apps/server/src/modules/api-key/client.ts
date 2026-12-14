/**
 * Recognising the app behind an API key from what it says about itself.
 *
 * Capio sends `User-Agent: Capio/<version> (<platform>)` and may send the name of the computer
 * in `X-Capio-Device`. Any program can send the same, so the result is a label for the owner and
 * nothing more: it never widens what a key may do. Everything here is the caller's own text and
 * ends up in the database and on screen, so it is cut down to a few plain characters first.
 */

export const CAPIO = "capio";

/** The product token a User-Agent has to start with. */
const CAPIO_TOKEN = "Capio/";

/** Header Capio may use for the name of the computer it runs on. */
export const CAPIO_DEVICE_HEADER = "x-capio-device";

const MAX_VERSION = 20;
const MAX_PLATFORM = 30;
const MAX_DEVICE = 60;
/** Only the start of a User-Agent is looked at; a real one is far shorter. */
const MAX_AGENT_READ = 200;
/** Raw header text read for a device name before it is cleaned. */
const MAX_DEVICE_READ = 400;

export interface RecognisedClient {
  client: typeof CAPIO;
  version: string | null;
  platform: string | null;
  device: string | null;
}

/** A header as Node hands it over: a repeated header becomes a list, and a list is not trusted. */
const single = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** Turns any white space into a space, keeps the characters `allowed` matches, folds spaces and cuts to `max`. */
function keep(text: string, allowed: RegExp, max: number): string | null {
  const kept = Array.from(text.replace(/\s/g, " "))
    .filter((char) => allowed.test(char))
    .join("")
    .replace(/ +/g, " ")
    .trim();
  const cut = Array.from(kept).slice(0, max).join("").trim();
  return cut === "" ? null : cut;
}

const VERSION_CHAR = /^[0-9A-Za-z.+-]$/;
const PLATFORM_CHAR = /^[0-9A-Za-z ._-]$/;
/** Letters and digits of any script, spaces and a little punctuation for names like "Anna's MacBook (2)". */
const DEVICE_CHAR = /^[\p{L}\p{M}\p{N} '’._()+&-]$/u;

/**
 * Node reads header bytes as Latin-1. A name Capio sent as UTF-8 ("Émile's Mac") is decoded
 * again; text that is not valid UTF-8 is used as it came.
 */
function fromHeaderBytes(value: string): string {
  const codes = Array.from(value, (char) => char.codePointAt(0) ?? 0);
  if (!codes.some((code) => code >= 0x80) || codes.some((code) => code > 0xff)) return value;
  const decoded = Buffer.from(value, "latin1").toString("utf8");
  return decoded.includes("�") ? value : decoded;
}

/**
 * Capio and its version, platform and computer, or null for any other caller. Only a User-Agent
 * that starts with the product token `Capio/` counts; the device header is read only then.
 */
export function recogniseClient(userAgent: unknown, deviceHeader?: unknown): RecognisedClient | null {
  const agent = single(userAgent)?.slice(0, MAX_AGENT_READ);
  if (!agent?.startsWith(CAPIO_TOKEN)) return null;

  const rest = agent.slice(CAPIO_TOKEN.length);
  // The version runs up to the first space or bracket: "0.9.0 (macOS)".
  const version = keep(rest.split(/[\s(]/, 1)[0] ?? "", VERSION_CHAR, MAX_VERSION);
  // The platform is the first part of the first comment: "(macOS 15.2; arm64)" gives "macOS 15.2".
  const comment = /\(([^)]*)\)/.exec(rest)?.[1] ?? "";
  const platform = keep(comment.split(";", 1)[0] ?? "", PLATFORM_CHAR, MAX_PLATFORM);
  const rawDevice = single(deviceHeader)?.slice(0, MAX_DEVICE_READ);
  const device = rawDevice ? keep(fromHeaderBytes(rawDevice), DEVICE_CHAR, MAX_DEVICE) : null;

  return { client: CAPIO, version, platform, device };
}

/** What a key has stored about its app, as far as recognition is concerned. */
export interface StoredClient {
  client: string | null;
  clientVersion: string | null;
  clientPlatform: string | null;
  clientDevice: string | null;
  clientSeenAt: Date | null;
}

/**
 * The fields to write on a key for what was recognised now, or null when nothing changed. A
 * request without a device name keeps the one already stored; the first sighting is kept.
 */
export function clientUpdate(stored: StoredClient, seen: RecognisedClient, now: Date): Partial<StoredClient> | null {
  const device = seen.device ?? (stored.client === seen.client ? stored.clientDevice : null);
  const changed =
    stored.client !== seen.client ||
    stored.clientVersion !== seen.version ||
    stored.clientPlatform !== seen.platform ||
    stored.clientDevice !== device;
  if (!changed) return null;
  return {
    client: seen.client,
    clientVersion: seen.version,
    clientPlatform: seen.platform,
    clientDevice: device,
    clientSeenAt: stored.clientSeenAt ?? now,
  };
}
