"use client";

import { useCallback, useEffect, useState } from "react";

import { getCapioOverview, type CapioOverview } from "@/http/endpoints/capio";

/** The Capio page's data: keys recognised as Capio, captures with their link, and totals. */
export function useCapioOverview(limit?: number) {
  const [overview, setOverview] = useState<CapioOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    try {
      setIsLoading(true);
      setOverview(await getCapioOverview(limit));
      setLoadError(false);
    } catch (error) {
      console.error("Failed to load Capio:", error);
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    void load();
  }, [load]);

  return { overview, isLoading, loadError, load };
}
