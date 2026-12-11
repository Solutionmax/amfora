"use client";

import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface Choice<T extends string> {
  value: T;
  title: ReactNode;
  sub?: ReactNode;
  /** Drawn at the end of the row: a small picture, or a field that belongs to this choice. */
  extra?: ReactNode;
}

/** Quiet radio rows: a round mark, a title and a line under it. Real radio buttons underneath. */
export function RadioRows<T extends string>({
  label,
  value,
  onChange,
  choices,
  disabled,
  className,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  choices: readonly Choice<T>[];
  disabled?: boolean;
  className?: string;
}) {
  const name = useId();

  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-1", className)}>
      {choices.map((choice) => {
        const id = `${name}-${choice.value}`;
        const on = choice.value === value;
        return (
          <div key={choice.value} className="flex items-center gap-3 py-1">
            <input
              id={id}
              type="radio"
              name={name}
              value={choice.value}
              checked={on}
              disabled={disabled}
              onChange={() => onChange(choice.value)}
              className={cn(
                "size-4 shrink-0 cursor-pointer appearance-none self-start rounded-full bg-surface shadow-[inset_0_0_0_1.5px_var(--line-2)] transition-shadow duration-150",
                "checked:shadow-[inset_0_0_0_5px_var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
                choice.extra && !choice.sub ? "self-center" : "mt-[3px]"
              )}
            />
            <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
              <span className="block text-[13.5px] font-semibold">{choice.title}</span>
              {choice.sub && <span className="block text-[12.5px] leading-[1.45] text-ink-3">{choice.sub}</span>}
            </label>
            {choice.extra}
          </div>
        );
      })}
    </div>
  );
}

/** A few options side by side in a tray; the chosen one stands out. Radio semantics for screen readers. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  disabled,
  id,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  disabled?: boolean;
  id?: string;
}) {
  const name = useId();

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={label}
      className="inline-flex w-max max-w-full flex-wrap gap-0.5 rounded-[9px] bg-surface-2 p-[3px] shadow-[inset_0_0_0_1px_var(--line)]"
    >
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            "relative grid h-8 cursor-pointer place-items-center rounded-[7px] px-3.5 text-[13px] font-medium text-ink-2 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/35",
            option.value === value
              ? "bg-surface font-semibold text-ink shadow-[0_0_0_1px_var(--line),0_1px_2px_rgba(14,32,54,.06)]"
              : "hover:text-ink",
            disabled && "cursor-not-allowed opacity-50"
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            disabled={disabled}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
