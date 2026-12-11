import { createTranslator } from "next-intl";

type Translator = ReturnType<typeof createTranslator>;

/** A settings row: one field full width, or two fields side by side. */
export type SettingsRow = string | readonly [string, string];

export interface SettingsBlock {
  /** Key under `admin.settings.blocks.<id>` or `settings.calm.blocks.<id>` for its title and description. */
  id: string;
  rows: readonly SettingsRow[];
}

export type PartId =
  | "general"
  | "storage"
  | "email"
  | "sign-in"
  | "external-sign-in"
  | "secrets"
  | "activity"
  | "customization";

export type RailSection = "server" | "access" | "look";

export interface SettingsPart {
  id: PartId;
  section: RailSection;
  /** The server group its settings are saved in. Null: the part draws its own page. */
  group: string | null;
  blocks: readonly SettingsBlock[];
}

/**
 * The settings area, part by part, in the order of the rail. Keys of a group that no part places
 * (and that are not hidden) still show up, in a closing "More" block on the first part of that
 * group, so a new server setting is never lost.
 */
export const PARTS: readonly SettingsPart[] = [
  // The address and the version are drawn by the General page itself.
  { id: "general", section: "server", group: "general", blocks: [{ id: "footer", rows: ["hideVersion"] }] },
  {
    id: "storage",
    section: "server",
    group: "storage",
    blocks: [
      { id: "limits", rows: ["maxFileSize", "maxTotalStoragePerUser"] },
      { id: "linkLifetime", rows: [["shareDefaultExpiryDays", "shareMaxExpiryDays"]] },
      { id: "cleanUp", rows: [["trashRetentionDays", "expiredLinkRetentionDays"]] },
    ],
  },
  {
    id: "email",
    section: "server",
    group: "email",
    blocks: [
      {
        id: "outgoing",
        rows: [
          "smtpEnabled",
          ["smtpHost", "smtpPort"],
          "smtpSecure",
          "smtpNoAuth",
          ["smtpUser", "smtpPass"],
          ["smtpFromName", "smtpFromEmail"],
          "smtpTrustSelfSigned",
        ],
      },
      { id: "notifications", rows: ["notifyDownloadEnabled", "notifyExpiryEnabled", "notifySecretOpenedEnabled"] },
    ],
  },
  {
    id: "sign-in",
    section: "access",
    group: "security",
    blocks: [
      { id: "passwords", rows: ["passwordAuthEnabled", ["passwordMinLength", "passwordResetTokenExpiration"]] },
      { id: "twoStep", rows: ["twoFactorRequired"] },
      { id: "wrongPasswords", rows: [["maxLoginAttempts", "loginBlockDuration"]] },
    ],
  },
  { id: "external-sign-in", section: "access", group: null, blocks: [] },
  {
    id: "secrets",
    section: "access",
    group: "security",
    blocks: [
      { id: "secrets", rows: [["secretsMaxDays", "secretsMaxOpens"]] },
      {
        id: "anonymousSecrets",
        rows: [
          "secretsAnonymousEnabled",
          ["secretsAnonymousMaxDays", "secretsAnonymousMaxOpens"],
          ["secretsAnonymousMaxLength", "secretsAnonymousPerHour"],
        ],
      },
    ],
  },
  {
    id: "activity",
    section: "access",
    group: "security",
    blocks: [
      { id: "activity", rows: [["activityRetentionDays", "activityPlace"]] },
      {
        id: "webhooks",
        rows: ["webhookUrl", "webhookSecret", "webhookFilesReceived", "webhookShareDownloaded", "webhookSecretOpened"],
      },
    ],
  },
  { id: "customization", section: "look", group: null, blocks: [] },
];

export const RAIL_SECTIONS: readonly RailSection[] = ["server", "access", "look"];

export const partById = (id: string): SettingsPart | undefined => PARTS.find((part) => part.id === id);

/** Where each part lives. */
export const partHref = (id: PartId) => `/settings/${id}`;

/** The tabs of the old settings page kept their place in the address after a #. */
export const LEGACY_HASHES: Record<string, PartId> = {
  general: "general",
  security: "sign-in",
  storage: "storage",
  email: "email",
  "auth-providers": "external-sign-in",
};

/** Set by the server or at install time; never a field here. The address is shown read only on General. */
const NOT_SHOWN = ["serverUrl", "firstUserAccess", "showHomePage", "jwtSecret"];

/** Name, logo, colours, theme, mail footer and the brand pack live under Customization. */
const isCustomizationKey = (key: string) => key.startsWith("app");

export function isFieldHidden(key: string): boolean {
  return NOT_SHOWN.includes(key) || isCustomizationKey(key);
}

/** Fields that only make sense while sending email is on. */
export const SMTP_FIELDS: readonly string[] = [
  "smtpHost",
  "smtpPort",
  "smtpUser",
  "smtpPass",
  "smtpSecure",
  "smtpNoAuth",
  "smtpTrustSelfSigned",
  "smtpFromName",
  "smtpFromEmail",
];

/** Fields that only make sense while secrets without an account are allowed. */
export const ANONYMOUS_SECRET_FIELDS: readonly string[] = [
  "secretsAnonymousMaxDays",
  "secretsAnonymousMaxOpens",
  "secretsAnonymousMaxLength",
  "secretsAnonymousPerHour",
];
/** Stored in seconds, shown and typed in minutes. */
export const MINUTES_FIELDS: readonly string[] = ["loginBlockDuration", "passwordResetTokenExpiration"];
/** Values stored in days, shown with a unit next to the input. */
export const DAYS_FIELDS: readonly string[] = [
  "activityRetentionDays",
  "shareDefaultExpiryDays",
  "shareMaxExpiryDays",
  "trashRetentionDays",
  "expiredLinkRetentionDays",
];
/** Other numbers with a unit next to them: the key under `admin.settings.units`. */
export const UNIT_FIELDS: Record<string, string> = {
  passwordMinLength: "characters",
  maxLoginAttempts: "tries",
};

/** How much of a visitor's place the activity log keeps. */
export const ACTIVITY_PLACE_OPTIONS: readonly string[] = ["city", "country", "off"];

/** Who has to set up a second step. The first is the installation default. */
export const TWO_FACTOR_REQUIRED_OPTIONS: readonly string[] = ["off", "admins", "all"];

/** Made by the server: shown to copy, never edited and never sent back. */
export const READ_ONLY_FIELDS: readonly string[] = ["webhookSecret"];

const SECONDS_PER_MINUTE = 60;

/** A stored number of seconds as minutes for the form. Empty stays empty. */
export function secondsToMinutes(seconds: string): string {
  if (seconds.trim() === "" || !Number.isFinite(Number(seconds))) return seconds;
  return String(Math.round((Number(seconds) / SECONDS_PER_MINUTE) * 100) / 100);
}

/** Minutes typed in the form back to whole seconds to store. */
export function minutesToSeconds(minutes: string): string {
  if (minutes.trim() === "" || !Number.isFinite(Number(minutes))) return minutes;
  return String(Math.round(Number(minutes) * SECONDS_PER_MINUTE));
}

/** Keys that have no title in the shared messages; their text lives under `settings.calm.fields`. */
const CALM_FIELDS = ["appPublicTheme", "appBrandpack", "authProvidersEnabled"];

function lookup(t: Translator, key: string, part: "title" | "description"): string | null {
  const admin = `admin.fields.${key}.${part}`;
  const calm = `settings.calm.fields.${key}.${part}`;
  const shared = `settings.fields.${key}.${part}`;

  if (t.has(admin)) return t(admin);
  if (CALM_FIELDS.includes(key) || t.has(calm)) return t(calm);
  if (t.has(shared)) return t(shared);

  return null;
}

/** Title of a setting, never a raw key: falls back to a readable version of the key itself. */
export function fieldTitle(t: Translator, key: string): string {
  return lookup(t, key, "title") ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
}

export function fieldDescription(t: Translator, key: string, fallback?: string): string | undefined {
  return lookup(t, key, "description") ?? fallback;
}

/** Title and description of a block: the admin texts first, then the ones the old settings page used. */
export function blockText(t: Translator, id: string, part: "title" | "description"): string {
  const admin = `admin.settings.blocks.${id}.${part}`;
  return t.has(admin) ? t(admin) : t(`settings.calm.blocks.${id}.${part}`);
}

const keysOf = (rows: readonly SettingsRow[]) => rows.flatMap((row) => (typeof row === "string" ? [row] : [...row]));

/** Every key a part places, in order. */
export const partKeys = (part: SettingsPart): string[] => part.blocks.flatMap((block) => keysOf(block.rows));

/**
 * The blocks of one part with the keys the server has. Pairs with one key left become a single row,
 * empty blocks go. The first part of a group also gets the keys no part of that group places.
 */
export function blocksForPart(part: SettingsPart, groupKeys: readonly string[]): SettingsBlock[] {
  const present = new Set(groupKeys);

  const blocks = part.blocks
    .map((block) => ({
      id: block.id,
      rows: block.rows
        .map((row): SettingsRow | null => {
          if (typeof row === "string") return present.has(row) ? row : null;
          const [a, b] = row.filter((key) => present.has(key));
          if (a && b) return [a, b] as const;
          return a ?? null;
        })
        .filter((row): row is SettingsRow => row !== null),
    }))
    .filter((block) => block.rows.length > 0);

  const siblings = PARTS.filter((other) => other.group !== null && other.group === part.group);
  if (siblings[0] !== part) return blocks;

  const placed = new Set(siblings.flatMap(partKeys));
  const rest = groupKeys.filter((key) => !placed.has(key) && !isFieldHidden(key));

  return rest.length > 0 ? [...blocks, { id: "more", rows: rest }] : blocks;
}
