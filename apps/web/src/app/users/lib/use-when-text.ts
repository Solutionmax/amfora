"use client";

import { useCallback } from "react";
import { useFormatter, useTranslations } from "next-intl";

import { whenOf } from "./when";

/** "Now", "Today 09:12", "Yesterday", "8 Dec" or "Never", for a sign in. */
export function useWhenText() {
  const t = useTranslations();
  const format = useFormatter();

  return useCallback(
    (iso: string | null | undefined) => {
      const when = whenOf(iso);
      switch (when.kind) {
        case "never":
          return t("admin.users.when.never");
        case "now":
          return t("admin.users.when.now");
        case "yesterday":
          return t("admin.users.when.yesterday");
        case "today":
          return t("admin.users.when.today", {
            time: format.dateTime(when.at, { hour: "2-digit", minute: "2-digit" }),
          });
        default:
          return format.dateTime(when.at, {
            day: "numeric",
            month: "short",
            ...(when.sameYear ? {} : { year: "numeric" }),
          });
      }
    },
    [t, format]
  );
}
