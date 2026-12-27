"use client";

import { useTranslations } from "next-intl";
import { UseFormReturn } from "react-hook-form";

import { Segmented } from "@/components/admin/choices";
import { CopyField } from "@/components/files/copy-field";
import { ChangedDot, Field } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { LineRow } from "@/components/ui/line-list";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  ACTIVITY_PLACE_OPTIONS,
  DAYS_FIELDS,
  fieldDescription,
  fieldTitle,
  MINUTES_FIELDS,
  READ_ONLY_FIELDS,
  TWO_FACTOR_REQUIRED_OPTIONS,
  UNIT_FIELDS,
} from "../constants";
import { Config } from "../types";
import { bytesToHumanReadable, FileSizeInput } from "./file-size-input";

const SECRET_PATTERN = /password|secret|pass$/i;

// Every group form has the same shape: `{ configs: Record<string, string> }`.
export type SettingsFormApi = UseFormReturn<any>;

interface SettingProps {
  config: Config;
  form: SettingsFormApi;
  disabled?: boolean;
}

interface BlockFieldProps extends SettingProps {
  /** Differs from what is stored: a dot after the label. */
  changed?: boolean;
  flash?: "ok" | "back";
}

const fieldName = (key: string) => `configs.${key}`;

type Translate = ReturnType<typeof useTranslations>;

/** The unit shown next to a number, if it has one. */
function unitOf(t: Translate, key: string): string | null {
  if (MINUTES_FIELDS.includes(key)) return t("admin.settings.units.minutes");
  if (DAYS_FIELDS.includes(key)) return t("settings.calm.units.days");
  return UNIT_FIELDS[key] ? t(`admin.settings.units.${UNIT_FIELDS[key]}`) : null;
}

function SettingControl({ config, form, disabled, invalid }: SettingProps & { invalid?: boolean }) {
  const t = useTranslations();
  const name = fieldName(config.key);
  const value = form.watch(name);
  const set = (next: string) => form.setValue(name, next, { shouldDirty: true });

  if (config.key === "maxFileSize" || config.key === "maxTotalStoragePerUser") {
    return (
      <FileSizeInput
        id={config.key}
        unitLabel={t("settings.calm.units.unit")}
        value={value || "0"}
        onChange={set}
        disabled={disabled}
        error={invalid}
        placeholder={t("settings.calm.noLimit")}
      />
    );
  }

  if (READ_ONLY_FIELDS.includes(config.key)) {
    // The saved value, not the form's: nothing here can change it.
    return <CopyField value={config.value} label={fieldTitle(t, config.key)} />;
  }

  if (config.key === "twoFactorRequired") {
    return (
      <Segmented
        id={config.key}
        label={fieldTitle(t, config.key)}
        value={value || TWO_FACTOR_REQUIRED_OPTIONS[0]}
        onChange={set}
        disabled={disabled}
        options={TWO_FACTOR_REQUIRED_OPTIONS.map((option) => ({
          value: option,
          label: t(`admin.settings.twoStep.${option}`),
        }))}
      />
    );
  }

  if (config.key === "smtpSecure" || config.key === "activityPlace") {
    const options =
      config.key === "smtpSecure"
        ? ["auto", "ssl", "tls", "none"].map((option) => ({
            value: option,
            label: t(`admin.settings.smtpSecure.${option}`),
          }))
        : ACTIVITY_PLACE_OPTIONS.map((option) => ({
            value: option,
            label: t(`settings.calm.fields.activityPlace.options.${option}`),
          }));

    return (
      <Select value={value || options[0].value} onValueChange={set} disabled={disabled}>
        <SelectTrigger id={config.key} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (config.type === "number" || config.type === "bigint") {
    const unit = unitOf(t, config.key);
    const inMinutes = MINUTES_FIELDS.includes(config.key);

    return (
      <div className="relative flex items-center">
        <Input
          id={config.key}
          type="number"
          inputMode="numeric"
          min={inMinutes ? undefined : (config.min ?? 0)}
          max={inMinutes ? undefined : config.max}
          step={inMinutes ? "any" : undefined}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          className={unit ? "pr-20" : undefined}
          {...form.register(name, {
            setValueAs: (raw: string | number) => (raw === "" ? "" : String(Number(raw))),
          })}
        />
        {unit && <span className="pointer-events-none absolute right-3 text-[13px] text-ink-3">{unit}</span>}
      </div>
    );
  }

  return (
    <Input
      id={config.key}
      type={SECRET_PATTERN.test(config.key) ? "password" : "text"}
      autoComplete={SECRET_PATTERN.test(config.key) ? "new-password" : "off"}
      disabled={disabled}
      {...form.register(name)}
    />
  );
}

/** A text, number or select setting: label and hint above the control. */
export function SettingField({ config, form, disabled, changed, flash }: BlockFieldProps) {
  const t = useTranslations();
  const error = form.formState.errors.configs as Record<string, { message?: string }> | undefined;
  const locked = config.lockedByServer === true;
  const message = error?.[config.key]?.message;

  const description = fieldDescription(t, config.key, config.description);
  const hint = locked
    ? [description, t(`settings.calm.fields.${config.key}.lockedByServer`)].filter(Boolean).join(" ")
    : description;

  return (
    <Field
      label={fieldTitle(t, config.key)}
      htmlFor={READ_ONLY_FIELDS.includes(config.key) || config.key === "twoFactorRequired" ? undefined : config.key}
      hint={hint}
      error={message}
      changed={changed}
      flash={flash}
    >
      <SettingControl config={config} form={form} disabled={disabled || locked} invalid={!!message} />
    </Field>
  );
}

/** An on/off setting: a line with title and explanation, the switch on the right. */
export function SettingSwitchRow({ config, form, disabled, changed, flash }: BlockFieldProps) {
  const t = useTranslations();
  const name = fieldName(config.key);
  const title = fieldTitle(t, config.key);

  return (
    <LineRow
      title={
        <label htmlFor={config.key}>
          {title}
          {changed !== undefined && <ChangedDot on={changed} />}
        </label>
      }
      sub={fieldDescription(t, config.key, config.description)}
    >
      <Switch
        id={config.key}
        checked={form.watch(name) === "true"}
        onCheckedChange={(checked) => form.setValue(name, checked ? "true" : "false", { shouldDirty: true })}
        disabled={disabled}
        data-flash={flash}
      />
    </LineRow>
  );
}

/**
 * A value as the leaving dialog shows it, with its unit or the name of the choice. Null for
 * passwords and keys, which are never shown.
 */
export function settingValueText(t: Translate, config: Config, value: string): string | null {
  const { key } = config;
  if (READ_ONLY_FIELDS.includes(key) || SECRET_PATTERN.test(key)) return null;
  if (config.type === "boolean") return value === "true" ? t("ui.leave.on") : t("ui.leave.off");
  if (key === "maxFileSize" || key === "maxTotalStoragePerUser") {
    if (!value || value === "0") return t("settings.calm.noLimit");
    const size = bytesToHumanReadable(value);
    return `${size.value} ${size.unit}`;
  }
  if (key === "twoFactorRequired") return t(`admin.settings.twoStep.${value || TWO_FACTOR_REQUIRED_OPTIONS[0]}`);
  if (key === "smtpSecure") return t(`admin.settings.smtpSecure.${value || "auto"}`);
  if (key === "activityPlace") {
    return t(`settings.calm.fields.activityPlace.options.${value || ACTIVITY_PLACE_OPTIONS[0]}`);
  }
  if ((config.type === "number" || config.type === "bigint") && value !== "") {
    const unit = unitOf(t, key);
    return unit ? `${value} ${unit}` : value;
  }
  return value;
}
