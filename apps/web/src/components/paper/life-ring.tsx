import { cn } from "@/lib/utils";

const SMALLEST_ARC = 0.02;
const FULLEST_ARC = 0.99;

/** The small ring: one turn is the whole lifetime, what is drawn is what is left. */
export function LifeRing({ fraction, className }: { fraction: number; className?: string }) {
  const left = Math.min(FULLEST_ARC, Math.max(SMALLEST_ARC, fraction));
  return (
    <svg className={cn("pp-mr", className)} viewBox="0 0 24 24" aria-hidden="true">
      <circle className="t" cx="12" cy="12" r="9" fill="none" strokeWidth="1.5" />
      <circle
        className="v"
        cx="12"
        cy="12"
        r="9"
        fill="none"
        strokeWidth="2.6"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${left * 100} 100`}
        transform="rotate(-90 12 12)"
      />
    </svg>
  );
}
