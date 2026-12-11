import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A few facts on one line between hairlines, no boxes: label in mono capitals, value under it. */
export function InlineFacts({
  facts,
  className,
}: {
  facts: { label: ReactNode; value: ReactNode; note?: ReactNode }[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-[repeat(auto-fit,minmax(0,1fr))] border-y border-line [&>div+div]:border-l [&>div+div]:border-line [&>div+div]:pl-[22px] max-sm:[&>div+div]:pl-3",
        className
      )}
    >
      {facts.map((fact, index) => (
        <div key={index} className="min-w-0 pb-3.5 pt-[13px]">
          <dt className="font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-3">{fact.label}</dt>
          <dd className="mt-[5px] truncate text-[15px] font-semibold tabular-nums">
            {fact.value}
            {fact.note && <small className="ml-1 text-[13px] font-normal text-ink-3">{fact.note}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
