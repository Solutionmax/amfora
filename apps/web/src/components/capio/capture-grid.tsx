import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Captures four to a row on a wide screen, two on a phone. */
export function CaptureGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-x-[18px] gap-y-[22px] sm:grid-cols-3 xl:grid-cols-4", className)}>
      {children}
    </div>
  );
}

export function CaptureGridSkeleton({ count, className }: { count: number; className?: string }) {
  return (
    <CaptureGrid className={className}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className="grid gap-2">
          <Skeleton className="aspect-[16/10] w-full rounded-lg" />
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </CaptureGrid>
  );
}
