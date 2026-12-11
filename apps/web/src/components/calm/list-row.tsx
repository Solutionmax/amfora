"use client";

import type { ReactNode } from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";

const ROW =
  "group/row relative -mx-3 flex min-h-[58px] items-center gap-3.5 rounded-[10px] px-3 py-2.5 outline-none transition-colors duration-100 before:pointer-events-none before:absolute before:inset-x-3 before:top-0 before:h-px before:bg-line";
const HOVER =
  "hover:bg-surface-2 hover:before:opacity-0 [&:hover+*]:before:opacity-0 focus-visible:ring-[3px] focus-visible:ring-primary/35";

/**
 * One line of a hairline list (dashboard Today, the activity log, received files): a grey icon,
 * a title and a quiet line, and something small at the end. `href` or `onSelect` make it a link or button.
 */
export function ListRow({
  icon,
  title,
  sub,
  end,
  href,
  onSelect,
  selected,
  dim,
  className,
  label,
}: {
  icon?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  end?: ReactNode;
  href?: string | null;
  onSelect?: () => void;
  /** The chosen one in a list with its detail beside it. */
  selected?: boolean;
  dim?: boolean;
  className?: string;
  /** Read out instead of the title when the row is a link or button. */
  label?: string;
}) {
  const body = (
    <>
      {icon && (
        <span
          aria-hidden="true"
          className={cn(
            "grid shrink-0 place-items-center text-ink-icon [&_svg]:size-[17px]",
            selected && "text-primary"
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <b
          className={cn(
            "block text-[14.5px] font-semibold max-sm:line-clamp-2 sm:truncate",
            dim && "font-medium text-ink-2"
          )}
        >
          {title}
        </b>
        {sub && <small className="block text-[12.5px] text-ink-3 max-sm:line-clamp-2 sm:truncate">{sub}</small>}
      </span>
      {end && <span className="flex shrink-0 items-center gap-2">{end}</span>}
    </>
  );
  const state = selected && "bg-primary-soft before:opacity-0 [&+*]:before:opacity-0";

  if (href)
    return (
      <Link href={href} aria-label={label} className={cn(ROW, HOVER, state, className)}>
        {body}
      </Link>
    );
  if (onSelect)
    return (
      <button
        type="button"
        onClick={onSelect}
        aria-label={label}
        aria-current={selected ? "true" : undefined}
        className={cn(ROW, HOVER, "w-full cursor-pointer text-left", state, className)}
      >
        {body}
      </button>
    );
  return (
    <div
      className={cn(ROW, "hover:bg-surface-2 hover:before:opacity-0 [&:hover+*]:before:opacity-0", state, className)}
    >
      {body}
    </div>
  );
}

/** The time at the end of a row, in mono. */
export function RowTime({ dateTime, children }: { dateTime: string; children: ReactNode }) {
  return (
    <time dateTime={dateTime} className="font-mono text-xs font-medium tabular-nums text-ink-3">
      {children}
    </time>
  );
}
