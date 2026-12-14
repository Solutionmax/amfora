import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** The product name; never translated. */
export const CAPIO_NAME = "Capio";

/** "Capio 0.9.0", or just the name when Capio sent no version. */
export const capioApp = (version: string | null | undefined) => (version ? `${CAPIO_NAME} ${version}` : CAPIO_NAME);

/**
 * Capio's own mark, four white corner brackets on indigo: the one colour in the app that is not
 * Amfora's. It stands for the app, so it looks the same in light and dark.
 */
export function CapioMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-[18px] shrink-0", className)}>
      <rect width="24" height="24" rx="6" fill="#5b5cf0" />
      <path
        d="M7 10V8a1 1 0 0 1 1-1h2M14 7h2a1 1 0 0 1 1 1v2M17 14v2a1 1 0 0 1-1 1h-2M10 17H8a1 1 0 0 1-1-1v-2"
        fill="none"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

const TAG =
  "ml-2 inline-flex shrink-0 items-center whitespace-nowrap rounded-full py-0.5 align-[1px] font-sans text-[11.5px] font-semibold leading-[1.35]";

/** "Capio" after the name of a key or file that came from it. */
export function CapioTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        TAG,
        "gap-[5px] pl-[3px] pr-2 bg-[#f1f1fe] text-[#3c3dbb] dark:bg-[#5b5cf0]/20 dark:text-[#c5c6ff]",
        className
      )}
    >
      <CapioMark className="size-[14px]" />
      {CAPIO_NAME}
    </span>
  );
}

/** A grey tag in the same shape, for a state such as "Waiting for first use". */
export function QuietTag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn(TAG, "bg-surface-2 px-[9px] text-ink-3", className)}>{children}</span>;
}

/** The band that carries the mark: Capio is connected, a file came from Capio. */
export const CAPIO_BAND =
  "bg-[#f6f6ff] shadow-[inset_0_0_0_1px_#dedffb] dark:bg-[#5b5cf0]/[0.09] dark:shadow-[inset_0_0_0_1px_rgba(91,92,240,0.32)]";
