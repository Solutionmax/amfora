/**
 * What a setting may hold. The Settings page gets the range from here and a save outside it is
 * refused. A number that was stored before this check existed and is too high counts as the highest,
 * anything else that does not fit as the fallback, so a mistake from then never breaks an installation.
 */
interface NumberRule {
  min: number;
  max: number;
  fallback: number;
}

const DAY_SECONDS = 24 * 60 * 60;
const MAX_DAYS = 3650;
const days = (min: number, fallback: number): NumberRule => ({ min, max: MAX_DAYS, fallback });

/** Sizes in bytes for which 0, or an empty field, means no limit. */
export const SIZE_LIMITS = ["maxFileSize", "maxTotalStoragePerUser"];

const NUMBERS: Record<string, NumberRule> = {
  maxFileSize: { min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 1024 ** 3 },
  maxTotalStoragePerUser: { min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 10 * 1024 ** 3 },
  shareDefaultExpiryDays: days(0, 0),
  shareMaxExpiryDays: days(0, 0),
  trashRetentionDays: days(1, 30),
  expiredLinkRetentionDays: days(0, 0),
  activityRetentionDays: days(1, 90),
  maxLoginAttempts: { min: 1, max: 1000, fallback: 5 },
  loginBlockDuration: { min: 60, max: 30 * DAY_SECONDS, fallback: 600 },
  passwordMinLength: { min: 6, max: 64, fallback: 8 },
  passwordResetTokenExpiration: { min: 60, max: 30 * DAY_SECONDS, fallback: 3600 },
  smtpPort: { min: 1, max: 65535, fallback: 587 },
  secretsMaxDays: days(1, 30),
  secretsMaxOpens: { min: 1, max: 1000, fallback: 10 },
  secretsAnonymousMaxDays: days(1, 7),
  secretsAnonymousMaxOpens: { min: 1, max: 1000, fallback: 3 },
  secretsAnonymousMaxLength: { min: 1, max: 100_000, fallback: 5000 },
  secretsAnonymousPerHour: { min: 1, max: 10_000, fallback: 10 },
};

const CHOICES: Record<string, readonly string[]> = {
  smtpSecure: ["auto", "ssl", "tls", "none"],
  activityPlace: ["city", "country", "off"],
};

/** The lowest and highest value of a number setting, for the Settings page. */
export function settingRange(key: string): { min: number; max: number } | null {
  const rule = Object.hasOwn(NUMBERS, key) ? NUMBERS[key] : null;
  return rule && { min: rule.min, max: rule.max };
}

const fits = (rule: NumberRule, value: string) =>
  /^\d+$/.test(value) && Number(value) >= rule.min && Number(value) <= rule.max;

/** The value as it counts: an empty size is no limit, a number that does not fit see NumberRule. */
export function settingInUse(key: string, stored: string): string {
  if (!Object.hasOwn(NUMBERS, key)) return stored;
  const value = stored.trim();
  if (value === "" && SIZE_LIMITS.includes(key)) return "0";
  const rule = NUMBERS[key];
  if (/^\d+$/.test(value) && Number(value) > rule.max) return String(rule.max);
  return fits(rule, value) ? value : String(rule.fallback);
}

/** A number setting as it counts, also when it is missing. */
export const numberInUse = (key: string, stored: string | null | undefined) => Number(settingInUse(key, stored ?? "x"));

function isWebAddress(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** Why a new value is refused, with the name of the setting in it; null when it is fine. */
export function settingError(key: string, value: string, type: string): string | null {
  if (Object.hasOwn(NUMBERS, key)) {
    const rule = NUMBERS[key];
    if (fits(rule, value) || (value.trim() === "" && SIZE_LIMITS.includes(key))) return null;
    return `${key} must be a whole number from ${rule.min} to ${rule.max}`;
  }
  if (Object.hasOwn(CHOICES, key)) {
    return CHOICES[key].includes(value) ? null : `${key} must be one of: ${CHOICES[key].join(", ")}`;
  }
  if (type === "boolean") return ["true", "false"].includes(value) ? null : `${key} must be true or false`;
  if (key === "webhookUrl") {
    return value.trim() === "" || isWebAddress(value.trim())
      ? null
      : "webhookUrl must be empty or an address that starts with http:// or https://";
  }
  if (key === "appPrimaryColor") {
    return /^(#[0-9a-f]{6})?$/i.test(value) ? null : "appPrimaryColor must be empty or a color such as #0079d2";
  }
  return null;
}
