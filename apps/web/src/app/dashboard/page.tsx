"use client";

import Link from "next/link";
import { IconPlus, IconUpload } from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";

import { ProtectedRoute } from "@/components/auth/protected-route";
import { Columns } from "@/components/calm/columns";
import { InlineError } from "@/components/files/inline-error";
import { GlobalDropZone } from "@/components/general/global-drop-zone";
import { linkStatus } from "@/components/general/share-tags";
import { FileManagerLayout } from "@/components/layout/file-manager-layout";
import { UploadFileModal } from "@/components/modals/upload-file-modal";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { ComingUp } from "./components/coming-up";
import { DashboardSkeleton } from "./components/dashboard-skeleton";
import { greetingKey } from "./components/greeting";
import { StoredOverview } from "./components/stored-overview";
import { TodayList } from "./components/today-list";
import { useDashboard } from "./hooks/use-dashboard";
import { comingUp, todayEvents } from "./lib/dashboard-feed";

const isOpen = (link: { expiration: string | null; isActive?: boolean }) => {
  const status = linkStatus(link);
  return status === "active" || status === "neverExpires";
};

export default function DashboardPage() {
  const t = useTranslations();
  const format = useFormatter();
  const { user, isAdmin } = useAuth();
  const dashboard = useDashboard({ withOwnStorage: isAdmin === false });
  const now = new Date();
  const selfName = user ? `${user.firstName} ${user.lastName}`.trim() : null;

  const renderContent = () => {
    if (dashboard.isLoading) return <DashboardSkeleton />;
    if (dashboard.loadError) return <InlineError message={dashboard.loadError} onRetry={dashboard.loadDashboardData} />;

    const links = dashboard.receiveLinks ?? [];
    return (
      <Columns
        asideWidth={300}
        main={
          <>
            <TodayList events={dashboard.events && todayEvents(dashboard.events, now)} selfName={selfName} />
            <ComingUp items={comingUp(dashboard.shares, links, now)} />
          </>
        }
        aside={
          <StoredOverview
            usage={isAdmin === false ? dashboard.storageUsage : null}
            disk={dashboard.diskSpace}
            files={dashboard.fileCount}
            folders={dashboard.folderCount}
            openShares={dashboard.shares.filter(isOpen).length}
            openLinks={dashboard.receiveLinks ? links.filter(isOpen).length : null}
          />
        }
      />
    );
  };

  return (
    <ProtectedRoute>
      <GlobalDropZone onSuccess={dashboard.loadDashboardData}>
        <FileManagerLayout
          variant="wide"
          title={t(`dashboard.greeting.${greetingKey(now.getHours())}`, { name: user?.firstName ?? "" })}
          subline={format.dateTime(now, { weekday: "long", day: "numeric", month: "long" })}
          actions={
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={dashboard.upload.open}>
                <IconUpload />
                {t("recentFiles.upload")}
              </Button>
              <Link href="/shares?new=1" className={buttonVariants()}>
                <IconPlus />
                {t("dashboard.calm.newShare")}
              </Link>
            </div>
          }
        >
          {renderContent()}
          <UploadFileModal
            isOpen={dashboard.upload.isOpen}
            onClose={dashboard.upload.close}
            onSuccess={dashboard.loadDashboardData}
          />
        </FileManagerLayout>
      </GlobalDropZone>
    </ProtectedRoute>
  );
}
