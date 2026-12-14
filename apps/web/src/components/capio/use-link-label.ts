"use client";

import { useTranslations } from "next-intl";

import { timeLeft, type LinkState } from "@/lib/capio";

/** "Link open, 6d 23h left", "Link ended" or "Kept in Amfora". */
export function useLinkLabel() {
  const t = useTranslations("capio");
  return (state: LinkState): string => {
    if (state.state === "kept") return t("card.kept");
    if (state.state === "ended") return t("card.linkEnded");
    if (state.leftMs === null) return t("card.linkOpenNoEnd");
    const left = timeLeft(state.leftMs);
    return t("card.linkOpen", { left: t(`left.${left.unit}`, left) });
  };
}
