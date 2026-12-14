"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

import { BrandCredit } from "@/components/brand/brand-credit";
import { Brand, Tools } from "@/components/brand/public-shell";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { PaperTable } from "@/components/paper/paper-shell";
import { useAppInfo } from "@/contexts/app-info-context";
import { cn } from "@/lib/utils";

/**
 * The page around an embedded file: the whole screen is the bench, the brand and the tools
 * on top, the credit below. The paper theme lays the same things on its own table.
 */
export function EmbedBench({ children, className }: { children: ReactNode; className?: string }) {
  const t = useTranslations();
  const { infoLoaded, appPublicTheme } = useAppInfo();

  // Wait for the name and the colours, so the page never shows the default brand first.
  if (!infoLoaded) return <LoadingScreen />;
  // The paper theme has its own table; what lies on it is the same.
  if (appPublicTheme === "paper") {
    return <PaperTable footnote={t("public.stage.sharedSecurely")}>{children}</PaperTable>;
  }

  return (
    <div
      className={cn(
        "bench relative grid min-h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] gap-[18px] px-[18px] pb-[22px] pt-[18px] text-ink md:px-10 md:pt-[26px]",
        className
      )}
    >
      <header className="flex items-center justify-between gap-4">
        <Brand />
        <Tools />
      </header>
      {children}
      <footer className="flex items-center justify-between gap-4 text-xs text-ink-3">
        <BrandCredit className="rounded-md hover:text-ink" />
        <span className="ml-auto">{t("public.stage.sharedSecurely")}</span>
      </footer>
    </div>
  );
}
