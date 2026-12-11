import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The list on the left and a quiet column on the right with a hairline between them (dashboard B).
 * `flip`: the narrow column is the left one (a list of links with the chosen one beside it).
 * Under the large breakpoint the two stack, the quiet column below a hairline; `phone` shows only one of them.
 */
export function Columns({
  main,
  aside,
  asideWidth = 300,
  flip,
  phone,
  className,
}: {
  main: ReactNode;
  aside: ReactNode;
  /** Width of the narrow column in pixels. */
  asideWidth?: number;
  flip?: boolean;
  /** Below the large breakpoint show only this column (a list, or the item chosen from it). */
  phone?: "main" | "aside";
  className?: string;
}) {
  const style = { "--aside": `${asideWidth}px` } as CSSProperties;

  if (flip) {
    return (
      <div className={cn("grid min-w-0 lg:grid-cols-[var(--aside)_minmax(0,1fr)]", className)} style={style}>
        <div className={cn("min-w-0 lg:pr-8", phone === "main" && "max-lg:hidden")}>{aside}</div>
        <div
          className={cn(
            "min-w-0 lg:border-l lg:border-line lg:pl-10",
            phone === "aside" && "max-lg:hidden",
            !phone && "max-lg:mt-8 max-lg:border-t max-lg:border-line max-lg:pt-7"
          )}
        >
          {main}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("grid min-w-0 lg:grid-cols-[minmax(0,1fr)_var(--aside)]", className)} style={style}>
      <div className={cn("min-w-0 lg:pr-11", phone === "aside" && "max-lg:hidden")}>{main}</div>
      <aside
        className={cn(
          "min-w-0 lg:border-l lg:border-line lg:pl-9",
          phone === "main" && "max-lg:hidden",
          !phone && "max-lg:mt-9 max-lg:border-t max-lg:border-line max-lg:pt-7"
        )}
      >
        {aside}
      </aside>
    </div>
  );
}
