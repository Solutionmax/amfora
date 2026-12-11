"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { EmbedBench } from "./embed-bench";

/** The file was removed, its share ended, or it never could be embedded: one answer for all of them. */
export function EmbedGone() {
  const t = useTranslations();

  return (
    <EmbedBench>
      <main className="flex min-w-0 flex-col items-start justify-center gap-5">
        <h1 className="share-rise font-display text-[32px] font-semibold leading-[1.04] tracking-[-0.03em] md:text-[44px]">
          {t("public.state.missing.title")}
        </h1>
        <p className="bench-frag share-rise w-full max-w-[520px] text-ink-2">{t("public.embed.gone")}</p>
        <Button asChild size="lg" variant="secondary" className="share-rise w-full max-w-[520px]">
          <Link href="/">{t("public.state.backHome")}</Link>
        </Button>
      </main>
    </EmbedBench>
  );
}
