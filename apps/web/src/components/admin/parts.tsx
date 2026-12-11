import type { CSSProperties, ReactNode } from "react";

import { FormSection } from "@/components/ui/form-section";
import { cn } from "@/lib/utils";

/** A heading above a column of lines, with an optional link on the right. */
export function AdminHeading({ children, action, id }: { children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-3">
      <h2 id={id} className="font-sans text-[14.5px] font-semibold tracking-normal">
        {children}
      </h2>
      {action}
    </div>
  );
}

/** Small mono label above a group of rows, with how many are in it. */
export function GroupLabel({
  children,
  count,
  className,
}: {
  children: ReactNode;
  count?: number;
  className?: string;
}) {
  return (
    <h2
      className={cn(
        "mono flex items-center gap-2 pb-2.5 pt-[26px] text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-3 first:pt-0",
        className
      )}
    >
      {children}
      {count !== undefined && <span className="text-ink-icon">{count}</span>}
    </h2>
  );
}

/** Label and value on one line, separated by hairlines. */
export function Ledger({
  rows,
  className,
  labelWidth,
}: {
  rows: readonly { label: ReactNode; value: ReactNode; key?: string }[];
  className?: string;
  /** Labels in a fixed column, values beside them, instead of the value on the right. */
  labelWidth?: number;
}) {
  return (
    <dl className={cn("flex flex-col [&>div+div]:border-t [&>div+div]:border-line", className)}>
      {rows.map((row, index) => (
        <div
          key={row.key ?? index}
          className={cn(
            "flex items-baseline gap-3 py-[11px] text-[13.5px]",
            labelWidth ? "justify-start first:pt-0" : "justify-between"
          )}
        >
          <dt className="flex shrink-0 items-center text-ink-3" style={labelWidth ? { width: labelWidth } : undefined}>
            {row.label}
          </dt>
          <dd className={cn("min-w-0 truncate font-medium tabular-nums text-ink", !labelWidth && "text-right")}>
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A quiet note under a page or block. */
export function CalmNote({ children, rule, className }: { children: ReactNode; rule?: boolean; className?: string }) {
  return (
    <p className={cn("mt-[18px] text-[12.5px] text-ink-3", rule && "border-t border-line pt-4", className)}>
      {children}
    </p>
  );
}

/** Two columns: the main column and a quiet one on the right, under each other on a phone. */
export function SplitColumns({
  main,
  aside,
  asideWidth = 300,
  className,
}: {
  main: ReactNode;
  aside: ReactNode;
  asideWidth?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("grid gap-9 lg:grid-cols-[minmax(0,1fr)_var(--aside)] lg:gap-0", className)}
      style={{ "--aside": `${asideWidth}px` } as CSSProperties}
    >
      <div className="min-w-0 lg:pr-11">{main}</div>
      <aside className="min-w-0 border-t border-line pt-7 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">{aside}</aside>
    </div>
  );
}

/** A band of a person or group page: the settings block with a narrower label column. */
export function Band({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <FormSection
      title={title}
      description={description}
      className={cn("text-[13.5px] first:pt-1.5 md:grid-cols-[150px_minmax(0,1fr)] md:gap-[30px]", className)}
    >
      {children}
    </FormSection>
  );
}

/** A quiet text button at the end of a line: Take out, Reset, Edit profile. */
export function QuietAction({
  children,
  onClick,
  disabled,
  tone = "ink",
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "ink" | "primary" | "warn";
  /** For screen readers when the text alone does not say what it acts on. */
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "rounded-sm text-[13px] font-medium transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 disabled:pointer-events-none disabled:opacity-50",
        tone === "ink" && "text-ink",
        tone === "primary" && "font-semibold text-primary",
        tone === "warn" && "font-semibold text-warn"
      )}
    >
      {children}
    </button>
  );
}
