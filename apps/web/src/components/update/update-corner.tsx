"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { useAuth } from "@/contexts/auth-context";
import { useUpdateStatus } from "@/hooks/use-update-status";
import { cornerNoticesFor } from "@/lib/update-notices";
import { UpdateNotice } from "./update-notice";
import { useUpdateInstall } from "./use-update-install";

/** As long as the slide out of a closed notice. */
const LEAVE_MS = 200;

/**
 * The update notices of the corner for this page, and the progress dialog their install button
 * opens. The dialog is returned on its own: it has to stay while the notices go away during an update.
 */
export function useCornerUpdates(): { cards: ReactNode; dialog: ReactNode } {
  const t = useTranslations();
  const pathname = usePathname();
  const { isAdmin } = useAuth();
  const status = useUpdateStatus((store) => store.status);
  const load = useUpdateStatus((store) => store.load);
  const dismiss = useUpdateStatus((store) => store.dismiss);
  const [leaving, setLeaving] = useState<string[]>([]);
  // Closes that wait for their slide out, by dismiss id.
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const install = useUpdateInstall({ onClosed: () => void load().catch(() => undefined) });

  const notices = cornerNoticesFor({ status, pathname, isAdmin: isAdmin === true });

  const close = useCallback(
    (dismissId: string) =>
      dismiss(dismissId).catch(() => {
        toast.error(t("updates.corner.hideFailed"));
      }),
    [dismiss, t]
  );

  // Leaving the page mid slide still closes the notice; it only skips the rest of the slide.
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const [dismissId, timer] of pending) {
        clearTimeout(timer);
        void close(dismissId);
      }
      pending.clear();
    };
  }, [close]);

  const onHide = (dismissId: string) => {
    if (timers.current.has(dismissId)) return;

    setLeaving((ids) => [...ids, dismissId]);
    timers.current.set(
      dismissId,
      setTimeout(() => {
        timers.current.delete(dismissId);
        void close(dismissId);
        setLeaving((ids) => ids.filter((id) => id !== dismissId));
      }, LEAVE_MS)
    );
  };

  const onInstall = async () => {
    const result = await install.start();
    if (result.status === "failed") toast.error(result.message);
  };

  const cards =
    status && notices.length > 0
      ? notices.map((notice) => (
          <UpdateNotice
            key={`${notice.level}:${notice.version}`}
            notice={notice}
            status={status}
            isStarting={install.isStarting}
            isLeaving={notice.dismissId !== null && leaving.includes(notice.dismissId)}
            onInstall={onInstall}
            onHide={() => notice.dismissId && onHide(notice.dismissId)}
          />
        ))
      : null;

  return { cards, dialog: isAdmin ? install.dialog : null };
}
