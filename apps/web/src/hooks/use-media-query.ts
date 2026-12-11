"use client";

import { useSyncExternalStore } from "react";

/** Whether a CSS media query matches now; false while rendering on the server. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

/** The large breakpoint of the layout, where a side column fits next to a list. */
export const LARGE_SCREEN = "(min-width: 1024px)";
