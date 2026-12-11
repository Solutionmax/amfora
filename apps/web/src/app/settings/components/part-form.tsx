"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormSection } from "@/components/ui/form-section";
import { LineList } from "@/components/ui/line-list";
import { SaveBar } from "@/components/ui/save-bar";
import { lifetimeSettingsProblem } from "@/lib/link-lifetime";
import {
  ANONYMOUS_SECRET_FIELDS,
  blocksForPart,
  blockText,
  MINUTES_FIELDS,
  minutesToSeconds,
  partById,
  READ_ONLY_FIELDS,
  secondsToMinutes,
  SMTP_FIELDS,
  type PartId,
  type SettingsRow,
} from "../constants";
import type { Config, GroupFormData } from "../types";
import { AnonymousSecretsNote } from "./anonymous-secrets-note";
import { PartHead, PartLoadError, PartLoading } from "./part-head";
import { useSettingsArea } from "./settings-context";
import { SettingField, SettingsFormApi, SettingSwitchRow } from "./settings-input";
import { SmtpTestButton } from "./smtp-test-button";

const formId = (part: string) => `settings-part-${part}`;
const keysOf = (rows: readonly SettingsRow[]) => rows.flatMap((row) => (typeof row === "string" ? [row] : [...row]));

/** Email fields follow the "send email" and "no sign in" switches, secret limits their own switch. */
function isVisible(key: string, form: SettingsFormApi): boolean {
  if (SMTP_FIELDS.includes(key) && form.watch("configs.smtpEnabled") !== "true") return false;
  if ((key === "smtpUser" || key === "smtpPass") && form.watch("configs.smtpNoAuth") === "true") return false;
  if (ANONYMOUS_SECRET_FIELDS.includes(key) && form.watch("configs.secretsAnonymousEnabled") !== "true") return false;
  return true;
}

/** Consecutive switches share one hairline list; other rows stand alone or in pairs. */
function renderRows(rows: readonly SettingsRow[], byKey: Map<string, Config>, form: SettingsFormApi): ReactNode[] {
  const out: ReactNode[] = [];
  let switches: Config[] = [];

  const flush = () => {
    if (switches.length === 0) return;
    const group = switches;
    out.push(
      <LineList key={`switches-${group[0].key}`} className="-my-3 min-w-0">
        {group.map((config) => (
          <SettingSwitchRow key={config.key} config={config} form={form} />
        ))}
      </LineList>
    );
    switches = [];
  };

  rows.forEach((row) => {
    const configs = (typeof row === "string" ? [row] : [...row])
      .filter((key) => isVisible(key, form))
      .map((key) => byKey.get(key))
      .filter((config): config is Config => !!config);

    if (configs.length === 0) return;
    if (configs.length === 1 && configs[0].type === "boolean") {
      switches.push(configs[0]);
      return;
    }

    flush();
    out.push(
      configs.length === 2 ? (
        <div key={configs[0].key} className="grid gap-[18px] sm:grid-cols-2 sm:gap-3.5">
          {configs.map((config) => (
            <SettingField key={config.key} config={config} form={form} />
          ))}
        </div>
      ) : (
        <SettingField key={configs[0].key} config={configs[0]} form={form} />
      )
    );
  });
  flush();

  return out;
}

/** What the form shows for a stored value: seconds become minutes. */
const shown = (key: string, stored: string | undefined) =>
  MINUTES_FIELDS.includes(key) ? secondsToMinutes(stored ?? "") : (stored ?? "");
/** What is stored for a value in the form. */
const stored = (key: string, value: string) => (MINUTES_FIELDS.includes(key) ? minutesToSeconds(value) : value);

/**
 * One part of the settings area: its blocks, label on the left and fields on the right, saved
 * through the floating bar that only shows after a change. `before` and `after` are drawn around
 * the blocks, such as the version on General.
 */
export function PartForm({ partId, before, after }: { partId: PartId; before?: ReactNode; after?: ReactNode }) {
  const t = useTranslations();
  const area = useSettingsArea();
  const part = partById(partId)!;

  const groupConfigs = useMemo(
    () => area.configs.filter((config) => (config.group || "general") === part.group),
    [area.configs, part.group]
  );
  const blocks = useMemo(
    () =>
      blocksForPart(
        part,
        groupConfigs.map((config) => config.key)
      ),
    [part, groupConfigs]
  );
  const keys = useMemo(() => blocks.flatMap((block) => keysOf(block.rows)), [blocks]);
  const initial = useMemo(
    () => Object.fromEntries(keys.map((key) => [key, shown(key, area.values[key])])),
    [keys, area.values]
  );
  const byKey = useMemo(() => new Map(groupConfigs.map((config) => [config.key, config])), [groupConfigs]);

  const form = useForm<GroupFormData>({ defaultValues: { configs: initial } });
  const initialKey = JSON.stringify(initial);
  useEffect(() => {
    form.reset({ configs: JSON.parse(initialKey) });
  }, [form, initialKey]);

  const onSubmit = async (data: GroupFormData) => {
    const values = Object.fromEntries(Object.entries(data.configs).map(([key, value]) => [key, String(value ?? "")]));
    const lifetimeProblem = lifetimeSettingsProblem(
      Number(values.shareDefaultExpiryDays ?? 0),
      Number(values.shareMaxExpiryDays ?? 0)
    );
    if (keys.includes("shareDefaultExpiryDays") && lifetimeProblem) {
      form.setError("configs.shareDefaultExpiryDays", {
        message: t(`settings.errors.${lifetimeProblem}`, { days: Number(values.shareMaxExpiryDays) }),
      });
      return;
    }

    const updates = keys
      .filter((key) => !READ_ONLY_FIELDS.includes(key) && key in values)
      .map((key) => ({ key, value: stored(key, values[key]) }))
      .filter((update) => update.value !== (area.values[update.key] ?? ""));
    if (updates.length === 0) {
      toast.info(t("settings.messages.noChanges"));
      form.reset({ configs: initial });
      return;
    }

    try {
      await area.save(updates);
      toast.success(t("admin.settings.saved", { part: t(`admin.settings.parts.${partId}.title`) }));
    } catch (error: any) {
      const message: string = error?.response?.data?.error || error?.message || "";
      const isLastSignIn = /password authentication|authentication provider/i.test(message);
      toast.error(isLastSignIn ? t("settings.errors.passwordAuthRequiresProvider") : t("settings.errors.updateFailed"));
    }
  };

  if (area.error && area.configs.length === 0) return <PartLoadError part={partId} />;
  if (area.isLoading) return <PartLoading part={partId} />;

  const valueOf = (key: string, fallback: string) => String(form.getValues(`configs.${key}`) || fallback);
  const smtpOn = form.watch("configs.smtpEnabled") === "true";

  return (
    <>
      <PartHead part={partId} />
      <form id={formId(partId)} onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <div className="border-t border-line [&>section:first-child]:pt-7 md:[&>section:first-child]:pt-8 md:[&>section]:grid-cols-[188px_minmax(0,1fr)] md:[&>section]:gap-9">
          {before}
          {blocks.map((block) => (
            <FormSection
              key={block.id}
              title={blockText(t, block.id, "title")}
              description={blockText(t, block.id, "description")}
            >
              {renderRows(block.rows, byKey, form as SettingsFormApi)}
              {/* The saved value: until it is saved the page still sends visitors to sign in. */}
              {block.id === "anonymousSecrets" && area.values.secretsAnonymousEnabled === "true" && (
                <AnonymousSecretsNote />
              )}
              {block.id === "activity" && (
                <p className="text-[12.5px] text-ink-3">{t("settings.calm.blocks.activity.note")}</p>
              )}
              {block.id === "outgoing" && smtpOn && (
                <SmtpTestButton
                  getFormValues={() => ({
                    smtpEnabled: valueOf("smtpEnabled", "false"),
                    smtpHost: valueOf("smtpHost", ""),
                    smtpPort: valueOf("smtpPort", ""),
                    smtpUser: valueOf("smtpUser", ""),
                    smtpPass: valueOf("smtpPass", ""),
                    smtpSecure: valueOf("smtpSecure", "auto"),
                    smtpNoAuth: valueOf("smtpNoAuth", "false"),
                    smtpTrustSelfSigned: valueOf("smtpTrustSelfSigned", "false"),
                  })}
                />
              )}
            </FormSection>
          ))}
        </div>
        {after}
      </form>
      <SaveBar
        visible={form.formState.isDirty}
        saving={form.formState.isSubmitting}
        onDiscard={() => form.reset({ configs: initial })}
        form={formId(partId)}
      />
    </>
  );
}
