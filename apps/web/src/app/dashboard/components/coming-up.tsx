"use client";

import Link from "next/link";
import { IconClock } from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";

import { ListRow } from "@/components/calm/list-row";
import { SectionHeading } from "@/components/calm/section-heading";
import { buttonVariants } from "@/components/ui/button";
import { whenItEnds, type ComingUpItem } from "../lib/dashboard-feed";

/** Shares and receive links that end within ten days, each with a way to change the date. */
export function ComingUp({ items }: { items: ComingUpItem[] }) {
  const t = useTranslations("dashboard.overview");
  const format = useFormatter();
  const now = new Date();

  if (items.length === 0) return null;

  return (
    <section aria-labelledby="dashboard-coming-up" className="mt-[30px]">
      <SectionHeading title={<span id="dashboard-coming-up">{t("comingUp")}</span>} />
      <div>
        {items.map((item) => {
          const name = item.name || t(item.kind === "share" ? "untitledShare" : "untitledLink");
          const values = {
            name,
            when: whenItEnds(item.ends, now),
            date: format.dateTime(item.ends, { day: "numeric", month: "short" }),
          };
          const page = item.kind === "share" ? "/shares" : "/reverse-shares";
          return (
            <ListRow
              key={`${item.kind}-${item.id}`}
              icon={<IconClock />}
              title={t(item.kind === "share" ? "shareEnds" : "linkCloses", values)}
              sub={t(item.kind === "share" ? "shareMeta" : "linkMeta", { count: item.count })}
              end={
                <Link
                  href={`${page}?id=${encodeURIComponent(item.id)}&edit=1`}
                  aria-label={t("changeDateFor", { name })}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {t("changeDate")}
                </Link>
              }
            />
          );
        })}
      </div>
    </section>
  );
}
