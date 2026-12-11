import { formatFileSize } from "@/utils/format-file-size";
import type { PartId } from "./constants";

/** A text under `admin.settings` with what to fill in. */
export interface Phrase {
  key: string;
  params?: Record<string, string | number>;
}

export interface OverviewLine {
  id: string;
  part: PartId;
  title: Phrase;
  sub: Phrase;
}

export interface OverviewFacts {
  configs: Record<string, string>;
  update: { available: boolean; current: string | null; latest: string | null } | null;
  /** Active people without a second step. Null while unknown. */
  withoutSecondStep: number | null;
  providers: readonly { name: string; enabled: boolean }[] | null;
}

const isOn = (value: string | undefined) => value === "true";
const bytes = (value: string | undefined) => Number(value ?? 0) || 0;
const hostOf = (address: string) => {
  try {
    return new URL(address).host;
  } catch {
    return address;
  }
};

/**
 * What the overview asks attention for, and what is good to know. A line goes away by itself once
 * the setting behind it changes, so nothing here is stored.
 */
export function overviewLines({ configs, update, withoutSecondStep }: OverviewFacts) {
  const look: OverviewLine[] = [];
  const know: OverviewLine[] = [];

  if (update?.available && update.latest) {
    look.push({
      id: "update",
      part: "general",
      title: { key: "lines.update.title", params: { version: update.latest } },
      sub: { key: "lines.update.sub", params: { version: update.current ?? "?" } },
    });
  }
  const twoStep = configs.twoFactorRequired ?? "off";
  if (twoStep !== "all" && withoutSecondStep && withoutSecondStep > 0) {
    look.push({
      id: "twoStep",
      part: "sign-in",
      title: { key: twoStep === "admins" ? "lines.twoStepAdmins.title" : "lines.twoStepNobody.title" },
      sub: { key: "lines.twoStepAdmins.sub", params: { count: withoutSecondStep } },
    });
  }
  if (!isOn(configs.smtpEnabled)) {
    look.push({
      id: "emailOff",
      part: "email",
      title: { key: "lines.emailOff.title" },
      sub: { key: "lines.emailOff.sub" },
    });
  }

  if (isOn(configs.secretsAnonymousEnabled)) {
    know.push({
      id: "anonymousSecrets",
      part: "secrets",
      title: { key: "lines.anonymousSecrets.title" },
      sub: { key: "lines.anonymousSecrets.sub", params: { count: Number(configs.secretsAnonymousPerHour ?? 0) } },
    });
  }
  if (isOn(configs.smtpEnabled) && configs.smtpHost) {
    know.push({
      id: "emailOn",
      part: "email",
      title: { key: "lines.emailOn.title", params: { host: configs.smtpHost } },
      sub: {
        key: "lines.emailOn.sub",
        params: { name: configs.smtpFromName || "Amfora", address: configs.smtpFromEmail || "?" },
      },
    });
  }
  if (configs.webhookUrl?.trim()) {
    know.push({
      id: "webhook",
      part: "activity",
      title: { key: "lines.webhook.title", params: { host: hostOf(configs.webhookUrl.trim()) } },
      sub: { key: "lines.webhook.sub" },
    });
  }

  return { look, know };
}

export interface PartSummary {
  value: Phrase;
  note: Phrase | null;
}

/** One line per part for "Every part" and the phone list: how it stands, in a few words. */
export function partSummary(part: PartId, facts: OverviewFacts & { theme: string; color: string }): PartSummary {
  const { configs, update, providers } = facts;

  switch (part) {
    case "general":
      return {
        value: { key: "summary.version", params: { version: update?.current ?? "?" } },
        note: update
          ? update.available && update.latest
            ? { key: "summary.updateReady", params: { version: update.latest } }
            : { key: "summary.upToDate" }
          : null,
      };
    case "storage":
      return {
        value:
          bytes(configs.maxTotalStoragePerUser) > 0
            ? { key: "summary.perPerson", params: { size: formatFileSize(bytes(configs.maxTotalStoragePerUser)) } }
            : { key: "summary.noLimitPerPerson" },
        note:
          bytes(configs.maxFileSize) > 0
            ? { key: "summary.filesUpTo", params: { size: formatFileSize(bytes(configs.maxFileSize)) } }
            : { key: "summary.anyFileSize" },
      };
    case "email":
      return isOn(configs.smtpEnabled)
        ? {
            value: { key: "summary.sending" },
            note: configs.smtpHost ? { key: "summary.raw", params: { text: configs.smtpHost } } : null,
          }
        : { value: { key: "summary.off" }, note: { key: "summary.nothingSent" } };
    case "sign-in":
      return {
        value:
          configs.passwordAuthEnabled === "false"
            ? { key: "summary.noPasswords" }
            : { key: "summary.password", params: { min: Number(configs.passwordMinLength ?? 0) } },
        note: { key: `summary.twoStep.${configs.twoFactorRequired ?? "off"}` },
      };
    case "external-sign-in": {
      if (configs.authProvidersEnabled === "false") return { value: { key: "summary.off" }, note: null };
      if (!providers) return { value: { key: "summary.raw", params: { text: "…" } }, note: null };
      const on = providers.filter((provider) => provider.enabled);
      return {
        value: on.length
          ? { key: "summary.providers", params: { name: on[0].name, more: on.length - 1 } }
          : { key: "summary.noneOn" },
        note: { key: "summary.providersOn", params: { on: on.length, total: providers.length } },
      };
    }
    case "secrets":
      return {
        value: { key: "summary.upToDays", params: { days: Number(configs.secretsMaxDays ?? 0) } },
        note: { key: isOn(configs.secretsAnonymousEnabled) ? "summary.openToVisitors" : "summary.membersOnly" },
      };
    case "activity":
      return {
        value: { key: "summary.keptDays", params: { days: Number(configs.activityRetentionDays ?? 0) } },
        note: { key: configs.webhookUrl?.trim() ? "summary.oneWebhook" : "summary.noWebhook" },
      };
    case "customization":
      return {
        value: { key: `customization.v2.theme.${facts.theme}` },
        note: facts.color ? { key: "summary.raw", params: { text: facts.color } } : null,
      };
  }
}
