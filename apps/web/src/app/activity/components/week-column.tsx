"use client";

import { useTranslations } from "next-intl";

import { BigFigure, Ledger, QuietNote } from "@/components/calm/ledger";
import { SectionHeading } from "@/components/calm/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActivityList } from "@/http/endpoints/activity";

/** The license of this place database asks for a visible credit. */
const CREDITED_SOURCE_PREFIX = "DBIP";
const CREDIT_URL = "https://db-ip.com";

/** The week in a few quiet lines: downloads large, the rest as a ledger, last week in one sentence. */
export function WeekColumn({ overview }: { overview: Pick<ActivityList, "summary" | "placeSource"> | null }) {
  const t = useTranslations("activity");
  const summary = overview?.summary;

  return (
    <section aria-labelledby="activity-week">
      <SectionHeading title={<span id="activity-week">{t("week.title")}</span>} />
      {summary ? (
        <>
          <BigFigure
            value={summary.downloads.thisWeek}
            unit={t("week.downloads", { count: summary.downloads.thisWeek })}
          />
          <Ledger
            gap
            rows={[
              { label: t("facts.opened"), value: summary.opened.thisWeek },
              { label: t("facts.filesReceived"), value: summary.filesReceived.thisWeek },
              { label: t("facts.failedSignIns"), value: summary.failedSignIns.thisWeek },
            ]}
          />
          <QuietNote>
            {t("week.lastWeek", { downloads: summary.downloads.lastWeek, opened: summary.opened.lastWeek })}
          </QuietNote>
        </>
      ) : (
        <div aria-busy="true">
          <Skeleton className="mt-2 h-8 w-28" />
          <Skeleton className="mt-5 h-24 w-full" />
        </div>
      )}
      <QuietNote>{t("hint")}</QuietNote>
      {overview?.placeSource?.startsWith(CREDITED_SOURCE_PREFIX) && (
        <a
          href={CREDIT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block rounded-sm text-[12.5px] font-medium text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-primary/35"
        >
          {t("credit")}
        </a>
      )}
    </section>
  );
}
