"use client";

import { useState } from "react";
import { IconActivity, IconDownload, IconEraser } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { ProtectedRoute } from "@/components/auth/protected-route";
import { Columns } from "@/components/calm/columns";
import { FilterTabs } from "@/components/calm/filter-tabs";
import { SearchField } from "@/components/calm/search-field";
import { ConfirmDeleteDialog } from "@/components/files/confirm-delete-dialog";
import { InlineError } from "@/components/files/inline-error";
import { FileManagerLayout } from "@/components/layout/file-manager-layout";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useAuth } from "@/contexts/auth-context";
import { useSecureConfigValue } from "@/hooks/use-secure-configs";
import { activityExportUrl, clearActivity } from "@/http/endpoints/activity";
import { cn } from "@/lib/utils";
import { ActivityList, ActivityRowsSkeleton } from "./components/activity-list";
import { WeekColumn } from "./components/week-column";
import { useActivity } from "./hooks/use-activity";
import { ACTIVITY_FILTERS, kindOf } from "./lib/activity-events";

function ActivityView() {
  const t = useTranslations("activity");
  const activity = useActivity();
  const { value: retentionDays } = useSecureConfigValue("activityRetentionDays");
  const { overview, events, filter, query } = activity;
  const days = Number(retentionDays);
  const { isAdmin } = useAuth();
  const [isClearing, setIsClearing] = useState(false);

  const clearLog = async () => {
    try {
      await clearActivity();
      toast.success(t("cleared"));
      setIsClearing(false);
      await activity.load();
    } catch (error) {
      console.error("Failed to clear activity:", error);
      toast.error(t("clearError"));
    }
  };

  const renderList = () => {
    if (activity.isLoading && events.length === 0) return <ActivityRowsSkeleton />;
    if (activity.loadError) {
      return <InlineError className="mt-4" message={t("loadError")} onRetry={() => void activity.load()} />;
    }
    if (events.length === 0) {
      const isFiltered = filter !== "all" || query !== "";
      return (
        <EmptyState
          icon={<IconActivity stroke={1.8} />}
          title={isFiltered ? t("noResults") : t("emptyTitle")}
          description={isFiltered ? undefined : t("emptyText")}
        />
      );
    }

    return (
      <div className={cn("transition-opacity duration-150", activity.isLoading && "opacity-60")} aria-live="polite">
        <ActivityList events={events} />
        {activity.moreError && (
          <InlineError className="mt-4" message={t("loadError")} onRetry={() => void activity.loadMore()} />
        )}
        {activity.hasMore && !activity.moreError && (
          <div className="mt-5">
            <Button variant="outline" onClick={() => void activity.loadMore()} disabled={activity.isLoadingMore}>
              {activity.isLoadingMore ? t("loadingMore") : t("loadMore")}
            </Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <FileManagerLayout
      variant="wide"
      title={t("pageTitle")}
      subline={
        <>
          {t("subline")}
          {Number.isInteger(days) && days > 0 && <> {t("kept", { days })}</>}
        </>
      }
      actions={
        <>
          <Button variant="outline" asChild>
            <a href={activityExportUrl({ kind: kindOf(filter), q: query })} download="activity.csv">
              <IconDownload />
              {t("exportCsv")}
            </a>
          </Button>
          {isAdmin && (
            <Button variant="outline" onClick={() => setIsClearing(true)}>
              <IconEraser />
              {t("clearLog")}
            </Button>
          )}
        </>
      }
    >
      <Columns
        main={
          <>
            <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
              <FilterTabs
                label={t("filterLabel")}
                value={filter}
                onChange={activity.setFilter}
                tabs={ACTIVITY_FILTERS.map((key) => ({
                  id: key,
                  label: t(`filters.${key}`),
                  count: overview ? (overview.counts[key] ?? 0) : undefined,
                }))}
              />
              <SearchField
                className="sm:ml-auto"
                value={activity.search}
                onChange={activity.setSearch}
                placeholder={t("search")}
              />
            </div>
            {renderList()}
          </>
        }
        aside={<WeekColumn overview={overview} />}
      />
      <ConfirmDeleteDialog
        open={isClearing}
        onClose={() => setIsClearing(false)}
        onConfirm={clearLog}
        title={t("clearTitle")}
        description={t("clearText")}
        confirmLabel={t("clearConfirm")}
      />
    </FileManagerLayout>
  );
}

export default function ActivityPage() {
  return (
    <ProtectedRoute>
      <ActivityView />
    </ProtectedRoute>
  );
}
