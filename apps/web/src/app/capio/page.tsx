"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { IconApi, IconCapture } from "@tabler/icons-react";
import { useNow, useTranslations } from "next-intl";

import { ProtectedRoute } from "@/components/auth/protected-route";
import { Columns } from "@/components/calm/columns";
import { FilterTabs } from "@/components/calm/filter-tabs";
import { SearchField } from "@/components/calm/search-field";
import { CAPIO_NAME } from "@/components/capio/capio-mark";
import { CaptureCard } from "@/components/capio/capture-card";
import { CaptureGrid, CaptureGridSkeleton } from "@/components/capio/capture-grid";
import { useCapioOverview } from "@/components/capio/use-capio-overview";
import { useCaptureThumbnails } from "@/components/capio/use-capture-thumbnails";
import { InlineError } from "@/components/files/inline-error";
import { FileManagerLayout } from "@/components/layout/file-manager-layout";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { CAPTURE_FILTERS, countByKind, filterCaptures, type CaptureFilter } from "@/lib/capio";
import { formatFileSize } from "@/utils/format-file-size";
import { CapioSide } from "./components/capio-side";

const MINUTE = 60_000;

/** Everything shared from Capio as pictures, each with how long its link stays open; beside it, which Mac and key. */
function CapioView() {
  const t = useTranslations("capio");
  const now = useNow({ updateInterval: MINUTE });
  const { overview, isLoading, loadError, load } = useCapioOverview();
  const [filter, setFilter] = useState<CaptureFilter>("all");
  const [query, setQuery] = useState("");

  const captures = useMemo(() => overview?.captures ?? [], [overview]);
  const counts = useMemo(() => countByKind(captures), [captures]);
  const visible = useMemo(() => filterCaptures(captures, filter, query), [captures, filter, query]);
  const thumbnails = useCaptureThumbnails(captures);

  const subline = overview
    ? t("page.subline", {
        links: overview.totals.openLinks,
        size: formatFileSize(Number(overview.totals.bytes)),
      })
    : undefined;

  const main = (() => {
    if (isLoading && !overview) return <CaptureGridSkeleton count={8} />;
    if (loadError) return <InlineError message={t("page.loadError")} onRetry={() => void load()} />;
    if (captures.length === 0)
      return (
        <EmptyState
          className="py-16"
          icon={<IconCapture />}
          title={t("page.emptyTitle")}
          description={t("page.emptyText")}
        />
      );
    if (visible.length === 0) return <EmptyState className="py-16" title={t("page.noResults")} />;
    return (
      <CaptureGrid>
        {visible.map((capture) => (
          <CaptureCard key={capture.id} capture={capture} url={thumbnails[capture.id]} now={now} />
        ))}
      </CaptureGrid>
    );
  })();

  return (
    <FileManagerLayout
      variant="wide"
      title={CAPIO_NAME}
      subline={subline}
      actions={
        <Button variant="outline" asChild>
          <Link href="/profile#api-keys">
            <IconApi />
            {t("page.keys")}
          </Link>
        </Button>
      }
    >
      <div className="grid gap-[18px]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <FilterTabs
            label={t("page.filterLabel")}
            value={filter}
            onChange={setFilter}
            tabs={CAPTURE_FILTERS.map((id) => ({
              id,
              label: t(`page.filters.${id}`),
              count: overview ? counts[id] : undefined,
            }))}
          />
          <span className="flex-1" />
          <SearchField value={query} onChange={setQuery} placeholder={t("page.search")} />
        </div>
        <Columns main={main} aside={<CapioSide keys={overview?.keys ?? []} captures={captures} now={now} />} />
      </div>
    </FileManagerLayout>
  );
}

export default function CapioPage() {
  return (
    <ProtectedRoute>
      <CapioView />
    </ProtectedRoute>
  );
}
