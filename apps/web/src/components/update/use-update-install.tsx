"use client";

import { useCallback, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { useTranslations } from "next-intl";

import { useUpdateStatus } from "@/hooks/use-update-status";
import { applyUpdate } from "@/http/endpoints/update";
import { UpdateProgressDialog } from "./update-progress-dialog";

interface Progress {
  isOpen: boolean;
  target: string | null;
}

/** How asking for the update went. `busy`: a click while the first one is still on its way, nothing to tell. */
export type StartResult = { status: "started" } | { status: "busy" } | { status: "failed"; message: string };

/** The reason the server gives, such as "an update is already running", when it gave one. */
function reasonOf(error: unknown): string | null {
  const reason: unknown = isAxiosError(error) ? error.response?.data?.error : null;
  return typeof reason === "string" && reason.trim() ? reason.trim() : null;
}

/**
 * Installing the waiting release: asking the host for it and the progress dialog that follows.
 * One flow for Settings, General, Version and the corner notices; whoever calls it renders `dialog`.
 */
export function useUpdateInstall({ onClosed }: { onClosed?: () => void } = {}) {
  const t = useTranslations();
  const latestVersion = useUpdateStatus((store) => store.status?.latestVersion ?? null);
  const [isStarting, setIsStarting] = useState(false);
  // State alone lets a fast double click through before the first render; the ref does not.
  const startingRef = useRef(false);
  const [progress, setProgress] = useState<Progress>({ isOpen: false, target: null });

  /** Opens the dialog for an update that is already running. */
  const showProgress = useCallback((target: string | null) => setProgress({ isOpen: true, target }), []);

  /** Asks the host to install the waiting release. */
  const start = useCallback(async (): Promise<StartResult> => {
    if (startingRef.current) return { status: "busy" };
    startingRef.current = true;
    setIsStarting(true);

    try {
      await applyUpdate();
      showProgress(latestVersion);
      return { status: "started" };
    } catch (error) {
      const reason = reasonOf(error);
      return {
        status: "failed",
        message: reason ? t("updates.corner.startFailed", { reason }) : t("updates.applyFailed"),
      };
    } finally {
      startingRef.current = false;
      setIsStarting(false);
    }
  }, [latestVersion, showProgress, t]);

  const dialog = (
    <UpdateProgressDialog
      open={progress.isOpen}
      targetVersion={progress.target}
      onClose={() => {
        setProgress((current) => ({ ...current, isOpen: false }));
        onClosed?.();
      }}
    />
  );

  return { start, isStarting, showProgress, dialog };
}
