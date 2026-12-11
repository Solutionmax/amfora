"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconChevronRight, IconDownload, IconExternalLink } from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { FormSection } from "@/components/ui/form-section";
import { Skeleton } from "@/components/ui/skeleton";
import { useUpdateStatus } from "@/hooks/use-update-status";
import { applyUpdate } from "@/http/endpoints/update";
import { cn } from "@/lib/utils";
import { bundledNotesFor, noteLines, releaseNotesUrl } from "../release-notes";
import { UpdateProgressDialog } from "./update-progress-dialog";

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
  const [progressOpen, setProgressOpen] = useState(false);
  const [progressTarget, setProgressTarget] = useState<string | null>(null);
  // Opening on its own happens once per page load, not again after the dialog is closed.
  const reopenedRef = useRef(false);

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

  useEffect(() => {
    load();
  }, [load]);

  // An update that was already running when the page loaded gets the same dialog.
  useEffect(() => {
    if (!status?.applying || reopenedRef.current) return;
    reopenedRef.current = true;
    setProgressTarget(status.latestVersion);
    setProgressOpen(true);
  }, [status]);

  const onApply = async () => {
    setIsBusy(true);
    setError(null);
    try {
      await applyUpdate();
      reopenedRef.current = true;
      setProgressTarget(status?.latestVersion ?? null);
      setProgressOpen(true);
    } catch {
      setError(t("updates.applyFailed"));
    } finally {
      setIsBusy(false);
    }
  };

  const onProgressClosed = () => {
    setProgressOpen(false);
    load();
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
            <Button type="button" disabled={isBusy} onClick={onApply}>
              <IconDownload aria-hidden="true" />
              {t("admin.settings.version.install", { version: status?.latestVersion ?? "" })}
            </Button>
          )}
        </div>
      )}

      {waitingNotes.length > 0 && (
        <section
          data-testid="update-waiting-notes"
          aria-label={t("admin.settings.version.newIn", { version: status?.latestVersion ?? "" })}
          className="border-t border-line pt-3.5"
        >
          <h3 className="mb-2 flex flex-wrap items-baseline gap-x-2 font-sans text-[13px] font-medium tracking-normal text-ink-2">
            {t("admin.settings.version.newIn", { version: status?.latestVersion ?? "" })}
            {released && <span className="text-[12.5px] font-normal text-ink-3">{released}</span>}
          </h3>
          <ReleaseNotes lines={waitingNotes} version={status?.latestVersion ?? null} />
        </section>
      )}

      {waitingNotes.length === 0 && runningNotes && (
        <details data-testid="update-running-notes" className="group border-t border-line pt-3.5">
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

      <UpdateProgressDialog open={progressOpen} targetVersion={progressTarget} onClose={onProgressClosed} />
    </FormSection>
  );
}
