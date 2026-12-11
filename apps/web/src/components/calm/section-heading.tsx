import type { ReactNode } from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";

const LINK_CLASS =
  "rounded-sm text-[13px] font-semibold text-primary outline-none hover:text-[color-mix(in_oklab,var(--primary)_75%,var(--ink))] focus-visible:ring-[3px] focus-visible:ring-primary/35";

/** A quiet heading over a block, with an optional link or action at the right: "Today ........ All activity". */
export function SectionHeading({
  title,
  href,
  linkLabel,
  action,
  as: Tag = "h2",
  className,
}: {
  title: ReactNode;
  href?: string;
  linkLabel?: ReactNode;
  /** A control instead of a link, for example a button that copies or opens something. */
  action?: ReactNode;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={cn("mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1", className)}>
      <Tag className="min-w-0 truncate font-sans text-[14.5px] font-semibold tracking-normal">{title}</Tag>
      {href && linkLabel && (
        <Link href={href} className={LINK_CLASS}>
          {linkLabel}
        </Link>
      )}
      {action}
    </div>
  );
}

/** A text button in the accent colour, the action twin of the heading link. */
export function TextButton({
  children,
  onClick,
  muted,
  className,
  ...rest
}: {
  children: ReactNode;
  onClick?: () => void;
  /** Grey instead of the accent: for Remove and Delete next to calmer things. */
  muted?: boolean;
  className?: string;
} & Omit<React.ComponentProps<"button">, "onClick" | "children" | "className">) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        LINK_CLASS,
        "cursor-pointer disabled:cursor-default disabled:opacity-45",
        muted && "text-ink-3 hover:text-ink",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Small mono capitals: the label of a column, a day or a part of a form. */
export function MonoLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-3 [font-variant-ligatures:none]",
        className
      )}
    >
      {children}
    </span>
  );
}

/** "Today · 5 events" over a group of rows. */
export function DayHeading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h3
      className={cn(
        "pb-2.5 pt-[26px] font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-3 first:pt-0",
        className
      )}
    >
      {children}
    </h3>
  );
}
