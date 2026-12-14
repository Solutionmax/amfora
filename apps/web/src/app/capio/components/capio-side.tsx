"use client";

import { useFormatter, useTranslations } from "next-intl";

import { Ledger, type LedgerRow } from "@/components/calm/ledger";
import { capioApp, CapioMark } from "@/components/capio/capio-mark";
import type { CapioKey, Capture } from "@/http/endpoints/capio";
import { lifetimeDays, newestCaptureOf } from "@/lib/capio";

/** Mac for a key that runs on macOS, otherwise the computer in general. */
const platformOf = (keys: CapioKey[]) => (keys.some((key) => /mac/i.test(key.platform ?? "")) ? "mac" : "other");

/** Per connected key what it is and how its links behave; then two short notes on where captures go. */
export function CapioSide({ keys, captures, now }: { keys: CapioKey[]; captures: Capture[]; now: Date }) {
  const t = useTranslations("capio.page");
  const format = useFormatter();
  const newest = captures[0] ?? null;
  const days = lifetimeDays(newest?.link ?? null);
  const platform = platformOf(keys);

  return (
    <div className="text-[13.5px] leading-[1.55] text-ink-3">
      {keys.map((key) => {
        const last = newestCaptureOf(key, keys.length, captures);
        const keyDays = lifetimeDays(last?.link ?? null);
        const rows: LedgerRow[] = [
          { label: t("ledger.app"), value: capioApp(key.version) },
          { label: t("ledger.key"), value: key.name },
          {
            label: t("ledger.lastCapture"),
            value: last ? format.relativeTime(new Date(last.createdAt), now) : t("ledger.none"),
          },
          ...(keyDays ? [{ label: t("ledger.linksStayOpen"), value: t("days", { count: keyDays }) }] : []),
        ];
        return (
          <section key={key.id} className="mb-5">
            <h2 className="flex min-w-0 items-center gap-[9px] font-display text-[15px] font-bold text-ink">
              <CapioMark />
              <span className="truncate">{key.device || key.name}</span>
            </h2>
            <Ledger className="mt-2.5" rows={rows} />
          </section>
        );
      })}
      <p className="mb-3">
        {days ? t("sideEnds", { days: t("days", { count: days }), platform }) : t("sideEndsUnknown", { platform })}
      </p>
      <p>{t("sideFolder")}</p>
    </div>
  );
}
