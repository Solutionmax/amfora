"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconChevronRight, IconPlus, IconUsersGroup } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { LoadError } from "@/app/settings/components/load-error";
import { AdminPage } from "@/components/admin/admin-page";
import { CalmNote } from "@/components/admin/parts";
import { AvatarStack } from "@/components/admin/people";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { listAdminGroups, type AdminGroup } from "@/http/endpoints/admin";
import { cn } from "@/lib/utils";
import { formatFileSize } from "@/utils/format-file-size";
import { GroupModal } from "./components/group-modal";

const GRID = "lg:grid lg:grid-cols-[24px_minmax(0,1.6fr)_170px_120px_70px_28px] lg:gap-[18px] lg:items-center";

function GroupRow({ group }: { group: AdminGroup }) {
  const t = useTranslations();
  const limit = group.storageLimitBytes;

  return (
    <li>
      <Link
        href={`/groups/${group.id}`}
        className={cn(
          "group flex min-h-16 items-center gap-3 py-2.5 transition-colors lg:-mx-3 lg:rounded-[10px] lg:px-3 lg:hover:bg-surface-2",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35",
          GRID
        )}
      >
        <IconUsersGroup className="size-[17px] shrink-0 text-ink-icon" strokeWidth={1.8} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[14px] font-semibold">{group.name}</b>
          <small className="block truncate text-[12.5px] text-ink-3">
            {group.description || t("admin.groups.memberCount", { count: group.members.length })}
          </small>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-[13px] text-ink-2">
          <AvatarStack people={group.members} />
          <span className="tabular-nums">
            <span className="lg:hidden">{t("admin.groups.memberCount", { count: group.members.length })}</span>
            <span className="hidden lg:inline">{group.members.length}</span>
          </span>
        </span>
        <span className="hidden text-[13px] text-ink-2 lg:block">
          {limit ? t("admin.groups.each", { size: formatFileSize(limit) }) : t("admin.groups.default")}
        </span>
        <span className="hidden text-[13px] tabular-nums text-ink-2 lg:block">{group.shareCount}</span>
        <IconChevronRight
          className="hidden size-4 text-transparent transition-colors group-hover:text-ink-icon group-focus-visible:text-ink-icon lg:block"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

function GroupsContent() {
  const t = useTranslations();
  const router = useRouter();
  const [groups, setGroups] = useState<AdminGroup[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  // The dialog is mounted per opening, so its fields start empty every time.
  const [dialogKey, setDialogKey] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await listAdminGroups();
      setGroups(data.groups);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const people = useMemo(
    () => new Set((groups ?? []).flatMap((group) => group.members.map((member) => member.id))).size,
    [groups]
  );

  const renderBody = () => {
    if (loadError && !groups) return <LoadError message={t("groups.errors.loadFailed")} onRetry={load} />;
    if (!groups) {
      return (
        <div aria-hidden="true" className="mt-8 grid gap-4">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-12 w-full" />
          ))}
        </div>
      );
    }
    if (groups.length === 0) {
      return (
        <EmptyState
          className="mt-8 border-t border-line"
          icon={<IconUsersGroup />}
          title={t("admin.groups.empty")}
          description={t("admin.groups.note")}
        />
      );
    }

    return (
      <>
        <div
          aria-hidden="true"
          className={cn(
            "mono mt-[18px] hidden pb-2.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-3 lg:grid",
            GRID
          )}
        >
          <span />
          <span>{t("admin.groups.columns.group")}</span>
          <span>{t("admin.groups.columns.members")}</span>
          <span>{t("admin.groups.columns.storage")}</span>
          <span>{t("admin.groups.columns.shares")}</span>
          <span />
        </div>
        <ul className="mt-5 border-y border-line lg:mt-0 [&>li+li]:border-t [&>li+li]:border-line">
          {groups.map((group) => (
            <GroupRow key={group.id} group={group} />
          ))}
        </ul>
        <CalmNote>{t("admin.groups.note")}</CalmNote>
      </>
    );
  };

  return (
    <AdminPage
      title={t("admin.nav.groups")}
      subline={groups ? t("admin.groups.subline", { groups: groups.length, people }) : undefined}
      actions={
        <Button type="button" onClick={() => setDialogKey(Date.now())}>
          <IconPlus aria-hidden="true" />
          {t("groups.new")}
        </Button>
      }
    >
      {renderBody()}
      {dialogKey !== null && (
        <GroupModal
          key={dialogKey}
          isOpen
          group={null}
          users={[]}
          onClose={() => setDialogKey(null)}
          onChanged={(group) => {
            setDialogKey(null);
            if (group) router.push(`/groups/${group.id}`);
          }}
        />
      )}
    </AdminPage>
  );
}

export default function GroupsPage() {
  return (
    <ProtectedRoute requireAdmin>
      <GroupsContent />
    </ProtectedRoute>
  );
}
