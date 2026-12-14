"use client";

import { useEffect, useState } from "react";

import { getCapioStatus, type CapioStatus } from "@/http/endpoints/capio";

// The menu is drawn again on every page; the last answer shows at once while a fresh one loads.
let lastStatus: CapioStatus | null = null;

/** Whether Capio is connected, for the menu. Null until the first answer; a failed check shows nothing. */
export function useCapioStatus(): CapioStatus | null {
  const [status, setStatus] = useState<CapioStatus | null>(lastStatus);

  useEffect(() => {
    let isCurrent = true;
    getCapioStatus()
      .then((next) => {
        lastStatus = next;
        if (isCurrent) setStatus(next);
      })
      .catch((error) => console.warn("Capio status not available:", error));
    return () => {
      isCurrent = false;
    };
  }, []);

  return status;
}
