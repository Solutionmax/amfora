"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { RadioRows } from "./choices";

export const GIB = 1024 ** 3;
/** The largest limit the field takes, 1 PB, well inside a safe number of bytes. */
const MAX_GB = 1024 * 1024;

/** Gigabytes typed in the field as bytes, or null when it is not a usable size. */
export function gbToBytes(text: string): number | null {
  const gb = Number(text.replace(",", ".").trim());
  if (!Number.isFinite(gb) || gb <= 0 || gb > MAX_GB) return null;
  return Math.round(gb * GIB);
}

export const bytesToGb = (bytes: number) => String(Math.round((bytes / GIB) * 100) / 100);

/**
 * Same as everyone, or an own limit in GB. Choosing "same" saves at once; an own limit saves when
 * the field is left or Enter is pressed.
 */
export function LimitChoice({
  label,
  bytes,
  same,
  own,
  disabled,
  onSave,
}: {
  label: string;
  /** The own limit now, null for the same as everyone. */
  bytes: number | null;
  same: { title: ReactNode; sub: ReactNode };
  own: { title: ReactNode; sub: ReactNode };
  disabled?: boolean;
  onSave: (bytes: number | null) => Promise<unknown>;
}) {
  const t = useTranslations();
  const inputId = useId();
  const [mode, setMode] = useState<"same" | "own">(bytes === null ? "same" : "own");
  const [text, setText] = useState(bytes === null ? "" : bytesToGb(bytes));
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setMode(bytes === null ? "same" : "own");
    setText(bytes === null ? "" : bytesToGb(bytes));
  }, [bytes]);

  const saveOwn = () => {
    const next = gbToBytes(text);
    setInvalid(next === null && text.trim() !== "");
    if (next === null || next === bytes) return;
    void onSave(next);
  };

  const choose = (next: "same" | "own") => {
    setMode(next);
    if (next === "same") {
      setInvalid(false);
      if (bytes !== null) void onSave(null);
      return;
    }
    requestAnimationFrame(() => document.getElementById(inputId)?.focus());
    if (gbToBytes(text) !== null) saveOwn();
  };

  const field = (
    <span
      className="flex h-9 w-24 shrink-0 items-center rounded-lg border border-line-2 bg-surface pr-2.5 text-[13px] focus-within:border-primary aria-[invalid=true]:border-bad"
      aria-invalid={invalid}
    >
      <input
        id={inputId}
        inputMode="decimal"
        value={text}
        disabled={disabled}
        aria-label={t("admin.limit.inGb", { what: label })}
        aria-invalid={invalid}
        onFocus={() => mode !== "own" && setMode("own")}
        onChange={(event) => setText(event.target.value)}
        onBlur={saveOwn}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            saveOwn();
          }
        }}
        placeholder="100"
        className="h-full min-w-0 flex-1 bg-transparent pl-3 tabular-nums outline-none"
      />
      <span className="text-[12px] text-ink-3" aria-hidden="true">
        GB
      </span>
    </span>
  );

  return (
    <div className="grid gap-1">
      <RadioRows
        label={label}
        value={mode}
        onChange={choose}
        disabled={disabled}
        className="gap-3"
        choices={[
          { value: "same", ...same },
          { value: "own", ...own, extra: field },
        ]}
      />
      {invalid && <p className="pl-7 text-[12.5px] text-bad">{t("admin.limit.invalid")}</p>}
    </div>
  );
}
