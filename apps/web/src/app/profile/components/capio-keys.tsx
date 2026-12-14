"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { IconArrowRight, IconX } from "@tabler/icons-react";
import { useFormatter, useNow, useTranslations } from "next-intl";

import { SectionHeading } from "@/components/calm/section-heading";
import { CAPIO_BAND, capioApp, CapioMark } from "@/components/capio/capio-mark";
import { closeBanner, isBannerClosed } from "@/components/capio/capio-storage";
import { CaptureCard } from "@/components/capio/capture-card";
import { CaptureGrid } from "@/components/capio/capture-grid";
import { useCapioOverview } from "@/components/capio/use-capio-overview";
import { useCaptureThumbnails } from "@/components/capio/use-capture-thumbnails";
import { Button } from "@/components/ui/button";
import type { ApiKey } from "@/http/endpoints/api-keys/types";
import { isSameDay } from "@/lib/capio";
import { cn } from "@/lib/utils";

const LATEST = 4;

export const isCapioKey = (key: ApiKey) => key.client === "capio";

/** "Capio 0.9.0 on macOS · Full access · made today · used 2 minutes ago". */
export function useCapioKeyLine() {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });

  return (key: ApiKey) => {
    const app = capioApp(key.clientVersion);
    const computer = key.clientDevice || key.clientPlatform;
    const made = isSameDay(new Date(key.createdAt), now)
      ? t("capio.keys.madeToday")
      : t("capio.keys.madeOn", {
          date: format.dateTime(new Date(key.createdAt), { day: "numeric", month: "short", year: "numeric" }),
        });
    return [
      computer ? t("capio.keys.appOn", { app, computer }) : app,
      t(key.scope === "full" ? "profile.apiKeys.full" : "profile.apiKeys.read"),
      made,
      key.lastUsedAt
        ? t("profile.calm.usedWhen", { when: format.relativeTime(new Date(key.lastUsedAt), now) })
        : t("capio.keys.notUsedYet"),
    ].join(" · ");
  };
}

/** "Capio is connected", for the key Capio was seen with last, until it is closed. */
export function CapioBanner({ keys }: { keys: ApiKey[] }) {
  const t = useTranslations("capio.keys");
  const format = useFormatter();
  const now = useNow();
  // Read after the first paint: the browser remembers which banners were closed.
  const [closed, setClosed] = useState<ReadonlySet<string> | null>(null);

  useEffect(() => {
    setClosed(new Set(keys.filter((key) => isBannerClosed(key.id)).map((key) => key.id)));
  }, [keys]);

  const key = keys
    .filter((candidate) => isCapioKey(candidate) && candidate.clientSeenAt)
    .sort((a, b) => (b.clientSeenAt ?? "").localeCompare(a.clientSeenAt ?? ""))[0];
  if (!closed || !key?.clientSeenAt || closed.has(key.id)) return null;

  const seen = new Date(key.clientSeenAt);
  const time = format.dateTime(seen, { hour: "2-digit", minute: "2-digit" });
  const when = isSameDay(seen, now)
    ? t("bannerToday", { time })
    : t("bannerOn", { date: format.dateTime(seen, { day: "numeric", month: "short" }), time });

  const close = () => {
    closeBanner(key.id);
    setClosed(new Set([...closed, key.id]));
  };

  // One row when there is room for it; in a narrow column the button goes under the text.
  return (
    <div role="status" className={cn("@container rounded-xl", CAPIO_BAND)}>
      <div className="relative grid grid-cols-[38px_minmax(0,1fr)] items-start gap-x-4 gap-y-3 py-4 pl-[18px] pr-12 @2xl:grid-cols-[38px_minmax(0,1fr)_auto] @2xl:items-center">
        <CapioMark className="size-[38px]" />
        <div className="min-w-0">
          <b className="block font-display text-[16px] font-bold text-ink">{t("bannerTitle")}</b>
          <p className="mt-[3px] text-[13.5px] text-ink-3">
            {t("bannerText", { name: key.name, app: capioApp(key.clientVersion), when })}
          </p>
        </div>
        <Button asChild className="col-start-2 justify-self-start @2xl:col-start-3">
          <Link href="/capio">
            <IconArrowRight />
            {t("openCapio")}
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={close}
          aria-label={t("closeBanner")}
          className="absolute right-2 top-2 text-ink-icon @2xl:top-1/2 @2xl:-translate-y-1/2"
        >
          <IconX />
        </Button>
      </div>
    </div>
  );
}

/** The four newest captures under the list of keys; nothing when there are none. */
export function LatestFromCapio() {
  const t = useTranslations("capio.keys");
  const now = useNow({ updateInterval: 60_000 });
  const { overview } = useCapioOverview(LATEST);
  const captures = overview?.captures ?? [];
  const thumbnails = useCaptureThumbnails(captures);
  if (captures.length === 0) return null;

  return (
    <div className="mt-4">
      <SectionHeading as="h3" title={t("latest")} href="/capio" linkLabel={t("openCapio")} className="mb-3.5" />
      <CaptureGrid className="sm:grid-cols-2 xl:grid-cols-2">
        {captures.map((capture) => (
          <CaptureCard key={capture.id} capture={capture} url={thumbnails[capture.id]} now={now} />
        ))}
      </CaptureGrid>
    </div>
  );
}

/** Next to the keys: how Amfora tells that a key is Capio, and what that does and does not mean. */
export function HowAmforaKnows() {
  const t = useTranslations("capio.keys");
  return (
    <aside className="mt-6 max-w-[30ch] text-[13px] leading-[1.55] text-ink-3 max-md:max-w-none">
      <h3 className="mb-1.5 font-sans text-[13.5px] font-semibold tracking-normal text-ink">{t("howTitle")}</h3>
      <p className="mb-2.5">{t("howSays")}</p>
      <p className="mb-2.5">{t("howSetUp")}</p>
      <p>{t("howRemove")}</p>
    </aside>
  );
}
