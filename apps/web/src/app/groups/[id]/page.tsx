"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { IconShare } from "@tabler/icons-react";
import axios from "axios";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";

import { LoadError } from "@/app/settings/components/load-error";
import { AdminPage } from "@/components/admin/admin-page";
import { LimitChoice } from "@/components/admin/limit-choice";
import { AdminHeading, Band, Ledger, QuietAction, SplitColumns } from "@/components/admin/parts";
import { fullName, PersonAvatar } from "@/components/admin/people";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { LineList, LineRow } from "@/components/ui/line-list";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useSecureConfigValue } from "@/hooks/use-secure-configs";
import { addGroupMember, removeGroupMember, updateGroup } from "@/http/endpoints";
import {
  getGroupDetail,
  listAdminUsers,
  setGroupStorageLimit,
  type GroupDetail,
  type ListedUser,
} from "@/http/endpoints/admin";
import { formatFileSize } from "@/utils/format-file-size";
import { GroupDeleteModal } from "../components/group-delete-modal";

const size = (bytes: number) => (bytes > 0 ? formatFileSize(bytes) : "0 GB");

function MembersBand({
  group,
  users,
  onAdd,
  onRemove,
}: {
  group: GroupDetail;
  users: readonly ListedUser[];
  onAdd: (userId: string) => Promise<unknown>;
  onRemove: (userId: string) => Promise<unknown>;
}) {
  const t = useTranslations();
  const [pick, setPick] = useState("");
  const candidates = users.filter((user) => user.isActive && !group.members.some((member) => member.id === user.id));

  return (
    <Band
      title={t("admin.groups.detail.members.title")}
      description={t("admin.groups.detail.members.description", { count: group.members.length })}
    >
      <div>
        {group.members.length > 0 ? (
          <LineList className="-mt-3">
            {group.members.map((member) => (
              <LineRow
                key={member.id}
                icon={<PersonAvatar person={member} />}
                title={fullName(member)}
                sub={member.email}
                className="min-h-[58px] py-2.5"
              >
                <span className="text-[13px] font-medium tabular-nums">{size(member.storageUsedBytes)}</span>
                <QuietAction
                  onClick={() => onRemove(member.id)}
                  label={t("admin.groups.detail.members.takeOut", { name: fullName(member) })}
                >
                  {t("admin.groups.takeOut")}
                </QuietAction>
              </LineRow>
            ))}
          </LineList>
        ) : (
          <p className="pb-1 text-[13px] text-ink-3">{t("admin.groups.detail.members.none")}</p>
        )}
        <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
          <Select value={pick} onValueChange={setPick} disabled={candidates.length === 0}>
            <SelectTrigger className="min-w-0 flex-1" aria-label={t("admin.groups.detail.members.addSomeone")}>
              <SelectValue placeholder={t("admin.groups.detail.members.addSomeone")} />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((user) => (
                <SelectItem key={user.id} value={user.id}>
                  {fullName(user)} ({user.email})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            disabled={!pick}
            onClick={async () => {
              await onAdd(pick);
              setPick("");
            }}
          >
            {t("admin.groups.detail.members.add")}
          </Button>
        </div>
      </div>
    </Band>
  );
}

function AboutBand({
  group,
  onSave,
  onDelete,
}: {
  group: GroupDetail;
  onSave: (body: { name: string; description: string }) => Promise<boolean>;
  onDelete: () => void;
}) {
  const t = useTranslations();
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(group.name);
    setDescription(group.description ?? "");
  }, [group.name, group.description]);

  const dirty = name.trim() !== group.name || description.trim() !== (group.description ?? "");

  return (
    <Band title={t("admin.groups.detail.about.title")} description={t("admin.groups.detail.about.description")}>
      <form
        className="grid gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          await onSave({ name: name.trim(), description: description.trim() });
          setBusy(false);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("groups.modal.name")} htmlFor="group-name">
            <Input id="group-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label={t("groups.modal.descriptionLabel")} htmlFor="group-description">
            <Input
              id="group-description"
              value={description}
              maxLength={200}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
        </div>
        {dirty && (
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy || name.trim().length === 0}>
              {busy ? t("common.saving") : t("common.save")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setName(group.name);
                setDescription(group.description ?? "");
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
          <QuietAction tone="warn" onClick={onDelete}>
            {t("admin.groups.detail.about.delete", { name: group.name })}
          </QuietAction>
          <span className="text-[12.5px] text-ink-3">
            {group.shareCount > 0
              ? t("admin.groups.detail.about.deleteInUse", { count: group.shareCount })
              : t("admin.groups.detail.about.deleteHint")}
          </span>
        </div>
      </form>
    </Band>
  );
}

function GroupAside({ group }: { group: GroupDetail }) {
  const t = useTranslations();
  const format = useFormatter();
  const day = (iso: string) => format.dateTime(new Date(iso), { day: "numeric", month: "short" });

  return (
    <div className="grid gap-7 text-[13.5px]">
      <section aria-labelledby="glance-heading">
        <AdminHeading id="glance-heading">{t("admin.groups.detail.glance")}</AdminHeading>
        <Ledger
          rows={[
            { key: "members", label: t("admin.groups.detail.membersLabel"), value: group.members.length },
            { key: "stored", label: t("admin.groups.detail.storedTogether"), value: size(group.storedBytes) },
            {
              key: "made",
              label: t("admin.groups.detail.made"),
              value: format.dateTime(new Date(group.createdAt), { day: "numeric", month: "short", year: "numeric" }),
            },
          ]}
        />
      </section>
      <section aria-labelledby="group-shares-heading">
        <AdminHeading id="group-shares-heading">{t("admin.groups.detail.shares")}</AdminHeading>
        {group.shares.length === 0 ? (
          <p className="text-[13px] text-ink-3">{t("admin.groups.detail.noShares")}</p>
        ) : (
          <LineList>
            {group.shares.map((share) => {
              const maker = share.creator ? fullName(share.creator) : t("admin.groups.detail.someone");
              return (
                <LineRow
                  key={share.id}
                  icon={<IconShare strokeWidth={1.8} />}
                  title={share.name || t("admin.groups.detail.unnamed")}
                  sub={
                    share.expiration
                      ? t("admin.groups.detail.shareEnds", { maker, day: day(share.expiration) })
                      : t("admin.groups.detail.shareNoEnd", { maker })
                  }
                  className="min-h-[56px] py-2.5"
                />
              );
            })}
          </LineList>
        )}
      </section>
    </div>
  );
}

function GroupContent({ id }: { id: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [users, setUsers] = useState<ListedUser[]>([]);
  const [failure, setFailure] = useState<"missing" | "error" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { value: defaultLimit } = useSecureConfigValue("maxTotalStoragePerUser");
  const defaultBytes = Number(defaultLimit) || 0;

  const load = useCallback(async () => {
    try {
      const { data } = await getGroupDetail(id);
      setGroup(data.group);
      setFailure(null);
    } catch (error) {
      setFailure(axios.isAxiosError(error) && error.response?.status === 404 ? "missing" : "error");
    }
  }, [id]);

  useEffect(() => {
    void load();
    listAdminUsers()
      .then(({ data }) => setUsers(data))
      .catch(() => toast.error(t("users.errors.loadFailed")));
  }, [load, t]);

  const change = async (action: () => Promise<unknown>, done: string, failed: string): Promise<boolean> => {
    try {
      await action();
      toast.success(done);
      return true;
    } catch (error) {
      const taken = axios.isAxiosError(error) && error.response?.data?.code === "GROUP_NAME_TAKEN";
      toast.error(taken ? t("groups.errors.nameTaken") : failed);
      return false;
    } finally {
      await load();
    }
  };

  const crumb = { href: "/groups", label: t("admin.nav.groups") };

  if (failure === "missing") {
    return (
      <AdminPage title={t("admin.groups.detail.missing")} crumb={crumb}>
        <EmptyState className="mt-8" title={t("admin.groups.detail.missingText")} />
      </AdminPage>
    );
  }

  const count = t("admin.groups.memberCount", { count: group?.members.length ?? 0 });

  return (
    <AdminPage
      title={group?.name ?? t("admin.nav.groups")}
      subline={group ? (group.description ? `${group.description}, ${count.toLowerCase()}` : count) : undefined}
      crumb={crumb}
    >
      {failure === "error" && !group && <LoadError message={t("groups.errors.loadFailed")} onRetry={load} />}
      {!group && !failure && <Skeleton className="mt-8 h-40 w-full" />}
      {group && (
        <SplitColumns
          className="mt-7"
          main={
            <>
              <MembersBand
                group={group}
                users={users}
                onAdd={(userId) =>
                  change(
                    () => addGroupMember(id, userId),
                    t("admin.groups.detail.members.added"),
                    t("groups.errors.memberFailed")
                  )
                }
                onRemove={(userId) =>
                  change(
                    () => removeGroupMember(id, userId),
                    t("admin.groups.detail.members.removed"),
                    t("groups.errors.memberFailed")
                  )
                }
              />
              <Band
                title={t("admin.groups.detail.storage.title")}
                description={t("admin.groups.detail.storage.description")}
              >
                <LimitChoice
                  label={t("admin.groups.detail.storage.title")}
                  bytes={group.storageLimitBytes ?? null}
                  same={{
                    title: t("admin.groups.detail.storage.same"),
                    sub: defaultBytes
                      ? t("admin.groups.detail.storage.sameHint", { size: formatFileSize(defaultBytes) })
                      : t("admin.groups.detail.storage.sameNoLimit"),
                  }}
                  own={{ title: t("admin.groups.detail.storage.own"), sub: t("admin.groups.detail.storage.ownHint") }}
                  onSave={(bytes) =>
                    change(
                      () => setGroupStorageLimit(id, bytes),
                      t("groups.messages.saved"),
                      t("groups.errors.saveFailed")
                    )
                  }
                />
              </Band>
              <AboutBand
                group={group}
                onSave={(body) =>
                  change(() => updateGroup(id, body), t("groups.messages.saved"), t("groups.errors.saveFailed"))
                }
                onDelete={() => setDeleting(true)}
              />
            </>
          }
          aside={<GroupAside group={group} />}
        />
      )}
      <GroupDeleteModal
        group={deleting ? group : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => router.replace("/groups")}
      />
    </AdminPage>
  );
}

export default function GroupPage() {
  const params = useParams<{ id: string }>();
  return (
    <ProtectedRoute requireAdmin>
      <GroupContent id={params.id} />
    </ProtectedRoute>
  );
}
