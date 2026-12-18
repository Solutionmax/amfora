"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconChevronRight, IconDownload, IconExternalLink } from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { FormSection } from "@/components/ui/form-section";
import { Skeleton } from "@/components/ui/skeleton";
import { useUpdateInstall } from "@/components/update/use-update-install";
import { useUpdateStatus } from "@/hooks/use-update-status";
import { cn } from "@/lib/utils";
import { bundledNotesFor, noteLines, releaseNotesUrl } from "../release-notes";

/** "See what changed" in the corner notices opens this block at one of these. */
const WAITING_NOTES_ID = "update-notes";
const RUNNING_NOTES_ID = "running-notes";

/** What a release changed, one line per change, and the way to the full notes on the website. */
function ReleaseNotes({ lines, version }: { lines: readonly string[]; version: string | null }) {
  const t = useTranslations();

  return (
    <>
      <ul className="grid list-disc gap-[5px] pl-4 text-[13px] leading-relaxed text-ink-2 marker:text-ink-icon">
        {lines.map((line, index) => (
          <li key={`${index}:${line}`}>{line}</li>
        ))}
      </ul>
      {!version?.includes("-") && (
        <a
          href={releaseNotesUrl(version)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2.5 inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
        >
          {t("updates.calm.fullNotes")}
          <IconExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      )}
    </>
  );
}

/**
 * The Version block of General: which version runs, whether a newer one exists, the button to
 * install it, and the release notes of both.
 */
export function VersionBand() {
  const t = useTranslations();
  const format = useFormatter();
  const status = useUpdateStatus((store) => store.status);
  const loadStatus = useUpdateStatus((store) => store.load);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Opening on its own happens once per page load, not again after the dialog is closed.
  const reopenedRef = useRef(false);
  const runningNotesRef = useRef<HTMLDetailsElement>(null);
  // Following a link from the corner happens once, when the notes are there to scroll to.
  const followedHashRef = useRef(false);

  const load = useCallback(
    async (refresh = false) => {
      setIsBusy(true);
      setError(null);
      try {
        await loadStatus(refresh);
      } catch {
        setError(t("updates.statusFailed"));
      } finally {
        setIsBusy(false);
      }
    },
    [loadStatus, t]
  );

  const install = useUpdateInstall({ onClosed: () => void load() });
  const { showProgress } = install;

  useEffect(() => {
    load();
  }, [load]);

  // An update that was already running when the page loaded gets the same dialog.
  useEffect(() => {
    if (!status?.applying || reopenedRef.current) return;
    reopenedRef.current = true;
    showProgress(status.latestVersion);
  }, [status, showProgress]);

  // "See what changed" in the corner: the notes of the waiting release, or those of the one that runs.
  useEffect(() => {
    if (!status || followedHashRef.current) return;
    const id = window.location.hash.slice(1);
    if (id !== WAITING_NOTES_ID && id !== RUNNING_NOTES_ID) return;
    followedHashRef.current = true;
    if (id === RUNNING_NOTES_ID && runningNotesRef.current) runningNotesRef.current.open = true;
    document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [status]);

  const onApply = async () => {
    setError(null);
    const result = await install.start();
    if (result.status === "started") reopenedRef.current = true;
    if (result.status === "failed") setError(result.message);
  };

  const checked = status?.checkedAt
    ? t("admin.settings.version.checked", { when: format.relativeTime(new Date(status.checkedAt), new Date()) })
    : null;

  const statusLine = (): { text: string | null; tone?: "bad" | "warn" } => {
    if (error) return { text: error, tone: "bad" };
    if (!status) return { text: null };
    if (!status.checkEnabled) return { text: t("updates.checkDisabled") };
    if (status.applying) return { text: t("updates.applying") };
    if (status.checkError) return { text: status.checkError, tone: "warn" };
    return { text: checked };
  };

  const canInstall = !!status?.updateAvailable && status.canApply && !status.applying;
  const line = statusLine();

  // A waiting update tells what it brings in its signed manifest; the running version in the notes it shipped with.
  const waitingNotes = status?.updateAvailable ? noteLines(status.notes) : [];
  const runningKeys = bundledNotesFor(status?.currentVersion);
  const runningNotes = runningKeys?.map((key) => t(`releaseNotes.items.${key}`));
  const releasedAt = status?.releasedAt ? new Date(status.releasedAt) : null;
  const released =
    releasedAt && !Number.isNaN(releasedAt.getTime())
      ? t("updates.calm.released", { date: format.dateTime(releasedAt, { dateStyle: "long" }) })
      : null;

  return (
    <FormSection title={t("admin.settings.version.title")} description={t("admin.settings.version.description")}>
      {!status && !error ? (
        <div className="grid gap-2" aria-hidden="true">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-48" />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <p className="text-[14px]">
              {t.rich("admin.settings.version.runs", {
                version: status?.currentVersion ?? "?",
                b: (chunks) => <b className="mono text-[15px] font-semibold">{chunks}</b>,
              })}
            </p>
            <p className="text-[12.5px] text-ink-3">
              <span className={cn(line.tone === "bad" && "text-bad", line.tone === "warn" && "text-warn")}>
                {line.text}
              </span>{" "}
              {(status?.checkEnabled || error) && (
                <button
                  type="button"
                  onClick={() => load(!error)}
                  disabled={isBusy}
                  className="rounded-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 disabled:opacity-60"
                >
                  {error ? t("storageUsage.retry") : t("admin.settings.version.checkAgain")}
                </button>
              )}
            </p>
            {status?.updateAvailable && !status.canApply && (
              <p className="text-[12.5px] text-ink-3">{t("updates.hostSideMissing")}</p>
            )}
          </div>
          {canInstall && (
            <Button type="button" disabled={isBusy || install.isStarting} onClick={onApply}>
              <IconDownload aria-hidden="true" />
              {t("admin.settings.version.install", { version: status?.latestVersion ?? "" })}
            </Button>
          )}
        </div>
      )}

      {waitingNotes.length > 0 && (
        <section
          id={WAITING_NOTES_ID}
          data-testid="update-waiting-notes"
          aria-label={t("admin.settings.version.newIn", { version: status?.latestVersion ?? "" })}
          className="scroll-mt-24 border-t border-line pt-3.5"
        >
          <h3 className="mb-2 flex flex-wrap items-baseline gap-x-2 font-sans text-[13px] font-medium tracking-normal text-ink-2">
            {t("admin.settings.version.newIn", { version: status?.latestVersion ?? "" })}
            {released && <span className="text-[12.5px] font-normal text-ink-3">{released}</span>}
          </h3>
          <ReleaseNotes lines={waitingNotes} version={status?.latestVersion ?? null} />
        </section>
      )}

      {runningNotes && (
        <details
          id={RUNNING_NOTES_ID}
          ref={runningNotesRef}
          data-testid="update-running-notes"
          className="group scroll-mt-24 border-t border-line pt-3.5"
        >
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-[6px] text-[13px] font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
            <IconChevronRight
              className="size-4 shrink-0 text-ink-icon transition-transform duration-150 group-open:rotate-90"
              aria-hidden="true"
            />
            {t("updates.calm.notesRunning", { version: status?.currentVersion ?? "" })}
          </summary>
          <div className="pb-1 pl-6 pt-3">
            <ReleaseNotes lines={runningNotes} version={status?.currentVersion ?? null} />
          </div>
        </details>
      )}

      {install.dialog}
    </FormSection>
  );
}
