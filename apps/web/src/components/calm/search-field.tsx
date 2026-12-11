"use client";

import { IconSearch } from "@tabler/icons-react";

import { cn } from "@/lib/utils";

/** A quiet search box with a grey magnifier. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Defaults to the placeholder. */
  label?: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex h-9 w-full items-center gap-[9px] rounded-[var(--radius)] border border-line-2 bg-surface px-3 transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/15 sm:w-[248px]",
        className
      )}
    >
      <IconSearch className="size-4 shrink-0 text-ink-icon" stroke={1.8} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3/80 [&::-webkit-search-cancel-button]:hidden"
      />
    </label>
  );
}
