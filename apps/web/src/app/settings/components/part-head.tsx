"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { IconArrowLeft } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import type { PartId } from "../constants";
import { LoadError } from "./load-error";
import { useSettingsArea } from "./settings-context";

/** Title and one line about the part. On a phone, a way back to the list of parts above it. */
export function PartHead({ part, action }: { part: PartId | "overview"; action?: ReactNode }) {
  const t = useTranslations();

  return (
    <div className="pb-[22px]">
      {part !== "overview" && (
        <Link
          href="/settings"
          className="mb-3 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-ink-3 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 lg:hidden"
        >
          <IconArrowLeft className="size-[15px] text-ink-icon" aria-hidden="true" />
          {t("settings.pageTitle")}
        </Link>
      )}
      <div className="flex items-baseline justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-[20px] font-bold leading-tight tracking-[-0.015em]">
            {t(`admin.settings.parts.${part}.title`)}
          </h2>
          <p className="mt-1 text-[13.5px] text-ink-3">{t(`admin.settings.parts.${part}.sub`)}</p>
        </div>
        {action}
      </div>
    </div>
  );
}

const SKELETON_BLOCKS = 2;
const SKELETON_FIELDS = 2;

/** The blocks of a part in outline while the settings load. */
export function PartLoading({ part }: { part: PartId | "overview" }) {
  return (
    <>
      <PartHead part={part} />
      <div aria-hidden="true" className="border-t border-line">
        {Array.from({ length: SKELETON_BLOCKS }, (_, block) => (
          <div
            key={block}
            className="grid gap-4 border-t border-line py-8 first:border-t-0 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10"
          >
            <div className="grid content-start gap-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-40" />
            </div>
            <div className="grid gap-5">
              {Array.from({ length: SKELETON_FIELDS }, (_, field) => (
                <div key={field} className="grid gap-2">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function PartLoadError({ part }: { part: PartId | "overview" }) {
  const t = useTranslations();
  const { reload } = useSettingsArea();

  return (
    <>
      <PartHead part={part} />
      <LoadError message={t("settings.errors.loadFailed")} onRetry={() => void reload()} />
    </>
  );
}
