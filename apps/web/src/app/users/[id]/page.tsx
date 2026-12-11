"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { IconMail } from "@tabler/icons-react";
import axios from "axios";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";

import { LoadError } from "@/app/settings/components/load-error";
import { AdminPage } from "@/components/admin/admin-page";
import { SplitColumns } from "@/components/admin/parts";
import { fullName, PersonAvatar } from "@/components/admin/people";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { addGroupMember, removeGroupMember, updateUser } from "@/http/endpoints";
import { getUserOverview, sendResetLink, type UserOverview } from "@/http/endpoints/admin";
import type { User } from "@/http/endpoints/auth/types";
import { UserAside } from "../components/user-aside";
import { AccountBand, GroupsBand, LimitBand, ProfileBand, RoleBand, SignInBand } from "../components/user-bands";
import { UserManagementModals } from "../components/user-management-modals";
import { useGroups } from "../hooks/use-groups";
import { useUserManagement } from "../hooks/use-user-management";

const RESET_ERRORS: Record<string, string> = {
  PASSWORD_SIGN_IN_OFF: "admin.users.detail.resetLink.passwordOff",
  EMAIL_OFF: "admin.users.detail.resetLink.emailOff",
  USER_INACTIVE: "admin.users.detail.resetLink.inactive",
};

function DetailSkeleton() {
  return (
    <div aria-hidden="true" className="mt-7 grid gap-6">
      {[0, 1, 2].map((row) => (
        <div key={row} className="grid gap-3 md:grid-cols-[150px_minmax(0,1fr)] md:gap-[30px]">
          <Skeleton className="h-4 w-24" />
          <div className="grid gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

function UserDetail({ id }: { id: string }) {
  const t = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const management = useUserManagement();
  const { modals, currentUser } = management;
  const { groups, reload: reloadGroups } = useGroups();
  const [overview, setOverview] = useState<UserOverview | null>(null);
  const [failure, setFailure] = useState<"missing" | "error" | null>(null);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await getUserOverview(id);
      setOverview(data);
      setFailure(null);
    } catch (error) {
      setFailure(axios.isAxiosError(error) && error.response?.status === 404 ? "missing" : "error");
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  // The dialogs work on the user as the users list has them; the overview stands in until it is in.
  const user: User | null = useMemo(() => {
    const listed = management.users.find((item) => item.id === id);
    if (listed) return listed;
    if (!overview) return null;
    return { ...overview.user, storageLimitBytes: overview.storage.ownLimitBytes } as unknown as User;
  }, [management.users, overview, id]);

  const isSelf = currentUser?.id === id;

  const change = async (action: () => Promise<unknown>, done = t("users.messages.updateSuccess")) => {
    try {
      await action();
      toast.success(done);
    } catch {
      toast.error(t("users.errors.submitFailed", { mode: t("users.modes.edit") }));
    } finally {
      await load();
    }
  };

  const withAfter =
    (action: () => Promise<boolean>, after: (ok: boolean) => void = () => void load()) =>
    async () => {
      const ok = await action();
      after(ok);
    };

  const onSendReset = async () => {
    if (!overview) return;
    setSending(true);
    try {
      await sendResetLink(id);
      toast.success(t("admin.users.detail.resetLink.sent", { email: overview.user.email }));
    } catch (error) {
      const code = axios.isAxiosError(error) ? error.response?.data?.code : undefined;
      toast.error(t(RESET_ERRORS[code] ?? "admin.users.detail.resetLink.failed"));
    } finally {
      setSending(false);
    }
  };

  if (failure === "missing") {
    return (
      <AdminPage title={t("admin.users.detail.missing")} crumb={{ href: "/users", label: t("users.calm.title") }}>
        <EmptyState className="mt-8" title={t("admin.users.detail.missingText")} />
      </AdminPage>
    );
  }

  const person = overview?.user;
  const roleWord = !person
    ? ""
    : !person.isActive
      ? t("admin.users.detail.roleWord.deactivated")
      : person.isAdmin
        ? t("admin.users.detail.roleWord.admin")
        : t("admin.users.detail.roleWord.user");
  const subline = !overview
    ? undefined
    : overview.groups.length > 0
      ? t("admin.users.detail.sublineGroups", {
          email: overview.user.email,
          role: roleWord,
          groups: format.list(
            overview.groups.map((group) => group.name),
            { type: "conjunction" }
          ),
        })
      : t("admin.users.detail.subline", { email: overview.user.email, role: roleWord });

  const openFor = (open: () => void, set: (value: User) => void) => () => {
    if (!user) return;
    set(user);
    open();
  };
  const edit = () => user && management.handleEditUser(user);

  return (
    <AdminPage
      title={person ? fullName(person) : t("users.calm.title")}
      subline={subline}
      crumb={{ href: "/users", label: t("users.calm.title") }}
      lead={person && <PersonAvatar person={person} size="lg" accent={isSelf} />}
      actions={
        overview && (
          <Button type="button" variant="outline" disabled={sending || !overview.user.isActive} onClick={onSendReset}>
            <IconMail aria-hidden="true" />
            {t("admin.users.detail.resetLink.button")}
          </Button>
        )
      }
    >
      {failure === "error" && !overview && <LoadError message={t("users.errors.loadFailed")} onRetry={load} />}
      {!overview && !failure && <DetailSkeleton />}
      {overview && (
        <SplitColumns
          className="mt-7"
          main={
            <>
              <ProfileBand overview={overview} onEdit={edit} />
              <RoleBand
                overview={overview}
                isSelf={isSelf}
                onChange={(isAdmin) => change(() => updateUser({ id, isAdmin }))}
              />
              <LimitBand
                overview={overview}
                onSave={(storageLimitBytes) => change(() => updateUser({ id, storageLimitBytes }))}
              />
              <GroupsBand
                overview={overview}
                groups={groups}
                onAdd={(groupId) =>
                  change(async () => {
                    await addGroupMember(groupId, id);
                    await reloadGroups();
                  }, t("admin.users.detail.groups.added"))
                }
                onRemove={(groupId) =>
                  change(async () => {
                    await removeGroupMember(groupId, id);
                    await reloadGroups();
                  }, t("admin.users.detail.groups.removed"))
                }
              />
              <SignInBand
                overview={overview}
                onNewPassword={edit}
                onResetTwoStep={openFor(modals.onResetModalOpen, modals.setResetModalUser)}
              />
              <AccountBand
                overview={overview}
                isSelf={isSelf}
                onToggleActive={openFor(modals.onStatusModalOpen, modals.setStatusModalUser)}
                onDelete={openFor(modals.onDeleteModalOpen, modals.setDeleteModalUser)}
              />
            </>
          }
          aside={<UserAside overview={overview} />}
        />
      )}
      <UserManagementModals
        modals={modals}
        selectedUser={management.selectedUser}
        deleteModalUser={management.deleteModalUser}
        statusModalUser={management.statusModalUser}
        resetModalUser={management.resetModalUser}
        onResetTwoFactor={withAfter(management.handleResetTwoFactor)}
        onSubmit={async (data) => {
          await management.onSubmit(data);
          await load();
        }}
        onDelete={withAfter(management.handleDeleteUser, (ok) => ok && router.replace("/users"))}
        onToggleStatus={withAfter(management.handleToggleUserStatus)}
        formMethods={management.formMethods}
      />
    </AdminPage>
  );
}

export default function UserPage() {
  const params = useParams<{ id: string }>();
  return (
    <ProtectedRoute requireAdmin>
      <UserDetail id={params.id} />
    </ProtectedRoute>
  );
}
