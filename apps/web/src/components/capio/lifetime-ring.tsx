import { cn } from "@/lib/utils";

/** A small ring that shows how much of a link's lifetime is left; empty once the link has ended. */
export function LifetimeRing({ fraction, className }: { fraction: number | null; className?: string }) {
  const left = fraction === null ? 100 : Math.round(fraction * 100);
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-4 shrink-0", className)}>
      <circle cx="12" cy="12" r="9" fill="none" strokeWidth="1.5" className="stroke-line-2" />
      {left > 0 && (
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          strokeWidth="2.6"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${left} 100`}
          transform="rotate(-90 12 12)"
          className="stroke-primary"
        />
      )}
    </svg>
  );
}
