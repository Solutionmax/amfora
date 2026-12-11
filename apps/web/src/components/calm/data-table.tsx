"use client";

import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Rows between hairlines on one column grid (`columns` is a CSS grid-template-columns value).
 * A hovered or chosen row becomes a soft rounded band that reaches 12px past the hairlines.
 */
export function DataTable({
  columns,
  label,
  children,
  className,
}: {
  columns: string;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="table"
      aria-label={label}
      className={cn("min-w-0", className)}
      style={{ "--cols": columns } as CSSProperties}
    >
      {children}
    </div>
  );
}

const GRID = "grid grid-cols-[var(--cols)] items-center gap-x-[18px]";

/** The column labels, in small mono capitals. */
export function DataTableHead({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      role="row"
      className={cn(
        GRID,
        "min-h-[34px] font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-3 [&>*]:whitespace-nowrap",
        className
      )}
    >
      {children}
    </div>
  );
}

/** A header cell; `sr` hides the words but keeps them for screen readers (the checkbox and actions columns). */
export function HeadCell({ children, sr, className }: { children?: ReactNode; sr?: boolean; className?: string }) {
  return (
    <span role="columnheader" className={cn(sr && "[&>span]:sr-only", className)}>
      {sr ? <span>{children}</span> : children}
    </span>
  );
}

/**
 * One row. `onOpen` makes the row itself open the item (click, Enter); controls inside keep their own clicks.
 * `selected`: ticked; `active`: the item that is open next to the list; `dim`: ended or used up.
 */
export function DataRow({
  children,
  selected,
  active,
  dim,
  onOpen,
  openLabel,
  className,
  ...rest
}: {
  children: ReactNode;
  selected?: boolean;
  active?: boolean;
  dim?: boolean;
  onOpen?: () => void;
  /** Read out for the row when it opens something. */
  openLabel?: string;
  className?: string;
} & Omit<React.ComponentProps<"div">, "children" | "className">) {
  const handleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onOpen || event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpen();
    }
  };

  return (
    <div
      role="row"
      tabIndex={onOpen ? 0 : undefined}
      aria-label={onOpen ? openLabel : undefined}
      aria-selected={selected || active ? true : undefined}
      data-state={selected ? "selected" : active ? "active" : undefined}
      onClick={
        onOpen
          ? (event) => {
              if ((event.target as HTMLElement).closest("button, a, input, label, [role=checkbox], [role=menuitem]"))
                return;
              onOpen();
            }
          : undefined
      }
      onKeyDown={handleKey}
      className={cn(
        GRID,
        "group/row relative -mx-3 min-h-[58px] rounded-[10px] px-3 py-2 outline-none transition-colors duration-100",
        "before:pointer-events-none before:absolute before:inset-x-3 before:top-0 before:h-px before:bg-line",
        "hover:bg-surface-2 hover:before:opacity-0 [&:hover+[role=row]]:before:opacity-0",
        "focus-visible:ring-[3px] focus-visible:ring-primary/35",
        onOpen && "cursor-pointer",
        (selected || active) &&
          "bg-primary-soft before:opacity-0 hover:bg-primary-soft [&+[role=row]]:before:opacity-0",
        active && !selected && "bg-surface-2 hover:bg-surface-2",
        dim && "[&_.row-title]:font-medium [&_.row-title]:text-ink-2 [&_.row-cell]:text-ink-3",
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/** Icon, title and a quiet line under it. */
export function NameCell({
  icon,
  title,
  sub,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <span role="cell" className={cn("flex min-w-0 items-center gap-3.5", className)}>
      {icon && (
        <span aria-hidden="true" className="grid shrink-0 place-items-center text-ink-icon [&_svg]:size-[17px]">
          {icon}
        </span>
      )}
      <span className="min-w-0">
        <b className="row-title block truncate text-[14.5px] font-semibold">{title}</b>
        {sub && <small className="block truncate text-[12.5px] text-ink-3">{sub}</small>}
      </span>
    </span>
  );
}

/** A plain value; `quiet` greys it (dates). */
export function Cell({ children, quiet, className }: { children?: ReactNode; quiet?: boolean; className?: string }) {
  return (
    <span
      role="cell"
      className={cn(
        "row-cell min-w-0 truncate text-[13px] tabular-nums",
        quiet ? "text-ink-3" : "text-ink-2",
        className
      )}
    >
      {children}
    </span>
  );
}

/**
 * Controls at the end of a row. `reveal` ones only show while the row is hovered or has focus
 * (on touch screens they always show); `children` always show.
 */
export function RowActions({
  reveal,
  children,
  className,
}: {
  reveal?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span role="cell" className={cn("flex items-center justify-end gap-0.5", className)}>
      {reveal && (
        <span className="flex items-center gap-1 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within/row:opacity-100 [@media(hover:hover)]:group-hover/row:opacity-100">
          {reveal}
        </span>
      )}
      {children}
    </span>
  );
}
