"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

/** A choice between a few options as buttons side by side, instead of a drop down. A radio group underneath. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  disabled,
  className,
}: {
  options: { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("flex h-9 rounded-[var(--radius)] border border-line-2 p-0.5", className)}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={String(option.value)}
            className={cn(
              "grid min-w-0 flex-1 cursor-pointer place-items-center whitespace-nowrap rounded-[6px] px-1.5 text-[13px] font-medium text-ink-2 transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-primary/35",
              checked ? "bg-primary-soft font-semibold text-primary" : "hover:bg-surface-2",
              (disabled || option.disabled) && "cursor-default opacity-45"
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={checked}
              disabled={disabled || option.disabled}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}
