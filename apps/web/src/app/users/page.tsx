"use client";

import { useMemo, useState } from "react";
import { IconSearch } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { LoadError } from "@/app/settings/components/load-error";
import { AdminPage } from "@/components/admin/admin-page";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { ListedUser } from "@/http/endpoints/admin";
import { GenerateInviteLinkModal } from "./components/generate-invite-link-modal";
import { UserManagementModals } from "./components/user-management-modals";
import { UsersHeader } from "./components/users-header";
import { UsersList, type UserRow } from "./components/users-list";
import { UsersSkeleton } from "./components/users-skeleton";
import { UsersToolbar } from "./components/users-toolbar";
import { useGroups } from "./hooks/use-groups";
import { useUserManagement } from "./hooks/use-user-management";
import { filterUsers, userCounts, type UserFilter } from "./lib/filter-users";

function UsersContent() {
  const t = useTranslations();
  const management = useUserManagement();
  const { isLoading, loadError, reloadUsers, currentUser } = management;
  const { groups } = useGroups();
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<UserFilter>("all");

  // The list answers with storage and the last sign in; the groups list says who is in which group.
  const users: UserRow[] = useMemo(
    () =>
      (management.users as ListedUser[]).map((user) => ({
        ...user,
        groupNames: groups.filter((group) => group.members.some((member) => member.id === user.id)).map((g) => g.name),
      })),
    [management.users, groups]
  );
  const shown = useMemo(() => filterUsers(users, filter, search), [users, filter, search]);
  const counts = userCounts(users);
  const ready = !isLoading && !loadError;

  const renderBody = () => {
    if (isLoading) return <UsersSkeleton />;
    if (loadError) return <LoadError message={t("users.errors.loadFailed")} onRetry={reloadUsers} />;

    return (
      <>
        <UsersToolbar filter={filter} onFilter={setFilter} search={search} onSearch={setSearch} counts={counts} />
        {shown.length > 0 ? (
          <UsersList users={shown} currentUserId={currentUser?.id} />
        ) : (
          <EmptyState
            className="mt-4 border-t border-line"
            icon={<IconSearch />}
            title={
              search.trim() ? t("users.calm.empty.search", { query: search.trim() }) : t("users.calm.empty.filter")
            }
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                {t("users.calm.empty.clear")}
              </Button>
            }
          />
        )}
      </>
    );
  };

  return (
    <AdminPage
      title={t("users.calm.title")}
      subline={ready ? t("admin.users.subline", counts) : undefined}
      actions={
        <UsersHeader onCreateUser={management.handleCreateUser} onGenerateInvite={() => setIsInviteModalOpen(true)} />
      }
    >
      {renderBody()}
      <UserManagementModals
        modals={management.modals}
        selectedUser={management.selectedUser}
        deleteModalUser={management.deleteModalUser}
        statusModalUser={management.statusModalUser}
        resetModalUser={management.resetModalUser}
        onResetTwoFactor={management.handleResetTwoFactor}
        onSubmit={management.onSubmit}
        onDelete={management.handleDeleteUser}
        onToggleStatus={management.handleToggleUserStatus}
        formMethods={management.formMethods}
      />
      <GenerateInviteLinkModal isOpen={isInviteModalOpen} onClose={() => setIsInviteModalOpen(false)} />
    </AdminPage>
  );
}

export default function UsersPage() {
  return (
    <ProtectedRoute requireAdmin>
      <UsersContent />
    </ProtectedRoute>
  );
}
