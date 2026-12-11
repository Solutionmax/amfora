"use client";

import { useTranslations } from "next-intl";

import { BigFigure, Ledger, QuietNote } from "@/components/calm/ledger";
import { SectionHeading } from "@/components/calm/section-heading";
import type { TrashList } from "@/http/endpoints/trash";
import { formatFileSize } from "@/utils/format-file-size";

/** The quiet right column: how much the trash holds, and what goes first. */
export function TrashSummary({ list }: { list: TrashList }) {
  const t = useTranslations("trash.side");
  const files = list.items.filter((item) => item.kind === "file").length;
  const folders = list.items.filter((item) => item.kind === "folder");
  const filesInFolders = folders.reduce((sum, item) => sum + item.fileCount, 0);
  const first = list.items.reduce<TrashList["items"][number] | null>(
    (soonest, item) => (!soonest || item.daysLeft < soonest.daysLeft ? item : soonest),
    null
  );

  return (
    <section aria-labelledby="trash-summary">
      <SectionHeading title={<span id="trash-summary">{t("title")}</span>} />
      <BigFigure value={formatFileSize(list.totalBytes)} unit={t("items", { count: list.items.length })} />
      <Ledger
        gap
        rows={[
          { label: t("files"), value: files },
          {
            label: t("folders"),
            value: folders.length > 0 ? t("foldersValue", { count: folders.length, files: filesInFolders }) : 0,
          },
          { label: t("keptFor"), value: t("days", { count: list.retentionDays }) },
        ]}
      />
      <QuietNote>
        {t("counts")}
        {first && <> {t("first", { name: first.name, count: first.daysLeft })}</>}
      </QuietNote>
    </section>
  );
}
