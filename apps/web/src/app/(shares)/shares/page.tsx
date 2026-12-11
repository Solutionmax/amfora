"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { IconPlus, IconShare } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { ProtectedRoute } from "@/components/auth/protected-route";
import { FilterGroups, FilterTabs } from "@/components/calm/filter-tabs";
import { SearchField } from "@/components/calm/search-field";
import { InlineError } from "@/components/files/inline-error";
import { FileManagerLayout } from "@/components/layout/file-manager-layout";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useShareContext } from "@/contexts/share-context";
import { useShareManager } from "@/hooks/use-share-manager";
import type { ShareDetailActions } from "./components/share-detail-types";
import { ShareNewPanel } from "./components/share-new-panel";
import { ShareEditPanel } from "./components/share-panel";
import { SharedWithMeView, useSharedWithMe } from "./components/shared-with-me-view";
import { SharesModals } from "./components/shares-modals";
import { SharesTable } from "./components/shares-table";
import { useShareDetailActions } from "./hooks/use-share-detail-actions";
import { useShares } from "./hooks/use-shares";
import { filterShares, matchesFilter, openFirst, SHARE_FILTERS, type ShareFilter } from "./lib/share-list";

type ShareView = "mine" | "shared";

function TableSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-5 pt-4">
      {[0, 1, 2, 3].map((row) => (
        <Skeleton key={row} className="h-9 w-full" />
      ))}
    </div>
  );
}

/** One list of shares. A share opens in a panel on the right: ?id= edits one, ?new=1 makes one. */
function SharesView() {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const openId = params.get("id");
  const isNew = params.get("new") === "1";
  const { smtpEnabled } = useShareContext();
  const { shares, isLoading, loadError, retry, loadShares, handleCopyLink } = useShares();
  const sharedWithMe = useSharedWithMe();
  const shareManager = useShareManager(loadShares);
  const detailActions = useShareDetailActions(loadShares);
  const [view, setView] = useState<ShareView>("mine");
  const [filter, setFilter] = useState<ShareFilter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const visibleShares = useMemo(
    () => openFirst(filterShares(shares, filter, query), new Date()),
    [shares, filter, query]
  );
  const openShare = openId ? (shares.find((share) => share.id === openId) ?? null) : null;
  const endedCount = shares.filter((share) => matchesFilter(share, "expired")).length;
  const { setClearSelectionCallback } = shareManager;

  useEffect(() => {
    setClearSelectionCallback?.(() => setSelected(new Set()));
  }, [setClearSelectionCallback]);

  const open = (id: string) => router.push(`/shares?id=${encodeURIComponent(id)}`);
  const close = () => router.replace("/shares");

  const deleteShare = async (shareId: string) => {
    const deleted = await shareManager.handleDelete(shareId);
    if (deleted && shareId === openId) close();
  };

  const toggle = (id: string, checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  const actions: ShareDetailActions = {
    onCopyLink: handleCopyLink,
    onShowQr: shareManager.setShareToViewQrCode,
    onManageFiles: shareManager.setShareToManageFiles,
    onNotify: shareManager.handleNotifyRecipients,
    onDownloadAll: shareManager.handleDownloadShareFiles,
    onDelete: shareManager.setShareToDelete,
    onRemovePassword: detailActions.removePassword,
    onLink: shareManager.setShareToGenerateLink,
    onRemoveItem: (share, item) => detailActions.setItemToRemove({ share, item }),
    onNotifications: detailActions.saveNotifications,
  };

  const newButton = (
    <Button onClick={() => router.push("/shares?new=1")}>
      <IconPlus />
      {t("shares.calm.newShare")}
    </Button>
  );

  const renderMine = () => {
    if (isLoading) return <TableSkeleton />;
    if (loadError) return <InlineError message={t("shares.calm.loadError")} onRetry={retry} />;
    if (shares.length === 0)
      return (
        <EmptyState
          className="pt-[12vh]"
          icon={<IconShare />}
          title={t("shares.calm.emptyTitle")}
          description={t("shares.calm.emptyDescription")}
          action={newButton}
        />
      );
    if (visibleShares.length === 0)
      return (
        <EmptyState
          className="py-10"
          title={t("shares.calm.noResultsTitle")}
          description={t("shares.calm.noResultsDescription")}
          action={
            query ? (
              <Button variant="outline" size="sm" onClick={() => setQuery("")}>
                {t("shares.calm.clearSearch")}
              </Button>
            ) : undefined
          }
        />
      );
    return (
      <SharesTable
        shares={visibleShares}
        selected={selected}
        onToggle={toggle}
        onToggleAll={(checked) => setSelected(new Set(checked ? visibleShares.map((share) => share.id) : []))}
        onClear={() => setSelected(new Set())}
        onBulkDownload={shareManager.handleBulkDownload}
        onBulkDelete={shareManager.handleBulkDelete}
        activeId={openId}
        actions={{
          onOpen: (share) => open(share.id),
          onCopyLink: handleCopyLink,
          onShowQr: shareManager.setShareToViewQrCode,
          onDownloadAll: shareManager.handleDownloadShareFiles,
          onDelete: shareManager.setShareToDelete,
        }}
      />
    );
  };

  return (
    <FileManagerLayout
      variant="wide"
      title={t("shares.pageTitle")}
      subline={
        isLoading || shares.length === 0
          ? undefined
          : t("shares.calm.subline", { open: shares.length - endedCount, ended: endedCount })
      }
      actions={newButton}
    >
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <FilterGroups>
            <FilterTabs
              label={t("groups.sharedWithMe.tabs")}
              value={view}
              onChange={setView}
              tabs={[
                { id: "mine", label: t("groups.sharedWithMe.mine") },
                {
                  id: "shared",
                  label: t("groups.sharedWithMe.tab"),
                  count: sharedWithMe.isLoading ? undefined : sharedWithMe.shares.length,
                },
              ]}
            />
            {view === "mine" && (
              <FilterTabs
                label={t("shares.calm.filterLabel")}
                value={filter}
                onChange={setFilter}
                tabs={SHARE_FILTERS.map((key) => ({
                  id: key,
                  label: t(`shares.calm.filters.${key}`),
                  count: isLoading ? undefined : shares.filter((share) => matchesFilter(share, key)).length,
                }))}
              />
            )}
          </FilterGroups>
          {view === "mine" && (
            <SearchField
              className="sm:ml-auto"
              value={query}
              onChange={setQuery}
              placeholder={t("shares.calm.search")}
            />
          )}
        </div>

        {view === "mine" ? renderMine() : <SharedWithMeView {...sharedWithMe} />}
      </div>

      {openShare && (
        <ShareEditPanel
          key={openShare.id}
          share={openShare}
          onClose={close}
          actions={actions}
          smtpEnabled={smtpEnabled === "true"}
          reload={loadShares}
        />
      )}
      {isNew && (
        <ShareNewPanel
          onClose={close}
          onCreated={(id) => {
            void loadShares().then(() => router.replace(`/shares?id=${encodeURIComponent(id)}`));
          }}
        />
      )}

      <SharesModals
        shareManager={shareManager}
        detailActions={detailActions}
        onDeleteShare={deleteShare}
        onSuccess={loadShares}
      />
    </FileManagerLayout>
  );
}

export default function SharesPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={null}>
        <SharesView />
      </Suspense>
    </ProtectedRoute>
  );
}
