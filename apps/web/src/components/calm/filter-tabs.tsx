"use client";

import { cn } from "@/lib/utils";

export interface FilterTab<T extends string> {
  id: T;
  label: string;
  /** Shown in mono after the label; leave out for none. */
  count?: number;
}

/** Text tabs underlined in ink, with a count after each: "All 214 · Shares 151". One row is one choice. */
export function FilterTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  className,
}: {
  tabs: FilterTab<T>[];
  value: T;
  onChange: (value: T) => void;
  /** What the row chooses, for screen readers. */
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex min-w-0 gap-5 text-[13px]", className)}>
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              "shrink-0 cursor-pointer whitespace-nowrap border-b-2 pb-1.5 pt-[7px] outline-none transition-colors focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-primary/35",
              active ? "border-ink font-semibold text-ink" : "border-transparent font-medium text-ink-3 hover:text-ink"
            )}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className="ml-1.5 font-mono text-[11px] font-medium text-ink-3">{tab.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Two or more filter rows side by side, a hairline between them; on phones they stack. */
export function FilterGroups({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-start gap-y-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:[&>*+*]:ml-5 sm:[&>*+*]:border-l sm:[&>*+*]:border-line sm:[&>*+*]:pl-5",
        className
      )}
    >
      {children}
    </div>
  );
}
