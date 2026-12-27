import { MINUTES_FIELDS, minutesToSeconds, secondsToMinutes } from "./constants";
import type { Config } from "./types";

export interface SettingProblem {
  /** Under `settings.errors`. */
  key: "wholeNumber" | "minutes" | "webAddress";
  values?: { min: number; max: number };
}

function isWebAddress(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** Why the server would refuse this value of the form, or null. The range comes from the server. */
export function settingProblem(config: Config, value: string): SettingProblem | null {
  if (config.key === "webhookUrl") {
    return value.trim() === "" || isWebAddress(value.trim()) ? null : { key: "webAddress" };
  }
  // Sizes in bytes have their own field, which only makes values that fit.
  if (config.type !== "number" || config.min === undefined || config.max === undefined) return null;

  const inMinutes = MINUTES_FIELDS.includes(config.key);
  const stored = inMinutes ? minutesToSeconds(value) : value;
  if (/^\d+$/.test(stored) && Number(stored) >= config.min && Number(stored) <= config.max) return null;
  return inMinutes
    ? {
        key: "minutes",
        values: {
          min: Number(secondsToMinutes(String(config.min))),
          max: Number(secondsToMinutes(String(config.max))),
        },
      }
    : { key: "wholeNumber", values: { min: config.min, max: config.max } };
}
