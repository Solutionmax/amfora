import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface LedgerRow {
  label: ReactNode;
  value: ReactNode;
  /** A small colour square in front of the label, as in the storage split. */
  swatch?: string;
}

/** Label and value on one line, rows between hairlines. `gap`: a hairline above, set apart from what is over it. */
export function Ledger({ rows, gap, className }: { rows: LedgerRow[]; gap?: boolean; className?: string }) {
  return (
    <dl className={cn(gap && "mt-[18px] border-t border-line", className)}>
      {rows.map((row, index) => (
        <div
          key={index}
          className="flex items-baseline justify-between gap-3 border-t border-line py-[11px] text-[13.5px] first:border-t-0"
        >
          <dt className="flex min-w-0 items-center text-ink-3">
            {row.swatch && (
              <i aria-hidden="true" className={cn("mr-[9px] inline-block size-2 shrink-0 rounded-[3px]", row.swatch)} />
            )}
            {row.label}
          </dt>
          <dd className="min-w-0 text-right font-medium tabular-nums text-ink">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One large figure with a quiet unit after it: "18.4 GB of 50 GB". */
export function BigFigure({ value, unit, className }: { value: ReactNode; unit?: ReactNode; className?: string }) {
  return (
    <p className={cn("mt-2 flex flex-wrap items-baseline gap-x-2", className)}>
      <b className="font-display text-[32px] font-bold leading-none tracking-[-0.03em] tabular-nums">{value}</b>
      {unit && <span className="text-[14px] text-ink-3">{unit}</span>}
    </p>
  );
}

/** A quiet sentence under a side column. */
export function QuietNote({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("mt-[18px] text-[12.5px] leading-[1.55] text-ink-3", className)}>{children}</p>;
}
