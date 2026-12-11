"use client";

import Link from "next/link";
import { IconChevronRight } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { GroupLabel } from "@/components/admin/parts";
import { fullName, PersonAvatar } from "@/components/admin/people";
import { isNearLimit, StorageCell } from "@/components/admin/storage";
import type { ListedUser } from "@/http/endpoints/admin";
import { cn } from "@/lib/utils";
import { formatFileSize } from "@/utils/format-file-size";
import { groupUsers, type UserSection } from "../lib/filter-users";
import { useWhenText } from "../lib/use-when-text";

export type UserRow = ListedUser & { groupNames: string[] };

const GRID =
  "lg:grid lg:grid-cols-[30px_minmax(0,1.25fr)_minmax(0,1.45fr)_minmax(0,1.25fr)_150px_96px_28px] lg:gap-[18px] lg:items-center";

const SECTION_LABEL: Record<UserSection, string> = {
  admins: "admin.users.sections.admins",
  users: "admin.users.sections.users",
  deactivated: "admin.users.sections.deactivated",
};

function Row({ user, isSelf }: { user: UserRow; isSelf: boolean }) {
  const t = useTranslations();
  const when = useWhenText();
  const used = user.storageUsedBytes ?? 0;
  const limit = user.effectiveStorageLimitBytes ?? null;
  const groups = user.groupNames.join(", ");
  const off = !user.isActive;

  return (
    <li>
      <Link
        href={`/users/${user.id}`}
        className={cn(
          "group flex min-h-[54px] items-center gap-3 py-2 transition-colors lg:-mx-3 lg:rounded-[10px] lg:px-3 lg:hover:bg-surface-2",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35",
          GRID
        )}
      >
        <PersonAvatar person={user} accent={isSelf} className={cn(off && "opacity-55")} />
        <span className={cn("min-w-0 flex-1", off && "opacity-55")}>
          <b className="block truncate text-[14px] font-semibold">
            {fullName(user)}
            {isSelf && <span className="ml-1 font-medium text-ink-3">{t("admin.users.you")}</span>}
          </b>
          <small className="block truncate text-[12.5px] text-ink-3 lg:hidden">{groups || user.email}</small>
          <small className="hidden truncate text-[12.5px] text-ink-3 lg:block">@{user.username}</small>
        </span>
        <span className={cn("hidden truncate text-[13px] text-ink-2 lg:block", off && "opacity-55")}>{user.email}</span>
        <span
          className={cn(
            "hidden truncate text-[13px] text-ink-2 lg:block",
            off && "opacity-55",
            !groups && "text-ink-3"
          )}
        >
          {groups || t("admin.users.noGroup")}
        </span>
        <StorageCell used={used} limit={limit} className={cn("hidden lg:grid", off && "opacity-55")} />
        <span className={cn("mono hidden truncate text-[12px] text-ink-2 lg:block", off && "opacity-55")}>
          {when(user.lastSignInAt)}
        </span>
        <span
          className={cn(
            "grid shrink-0 justify-items-end text-[13px] font-semibold tabular-nums lg:hidden",
            off && "opacity-55"
          )}
        >
          <span className={cn(isNearLimit(used, limit) && "text-warn")}>{formatFileSize(used)}</span>
          <small className="text-[11.5px] font-normal text-ink-3">
            {limit ? t("admin.storage.of", { size: formatFileSize(limit) }) : t("admin.storage.noLimit")}
          </small>
        </span>
        <IconChevronRight
          className="hidden size-4 text-transparent transition-colors group-hover:text-ink-icon group-focus-visible:text-ink-icon lg:block"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

/** Everyone in three groups: administrators, users and deactivated. A row opens the person. */
export function UsersList({ users, currentUserId }: { users: readonly UserRow[]; currentUserId?: string }) {
  const t = useTranslations();
  const header = ["name", "email", "groups", "storage", "lastSignIn"] as const;

  return (
    <div>
      <div
        aria-hidden="true"
        className={cn(
          "mono mt-[18px] hidden pb-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-3 lg:grid",
          GRID
        )}
      >
        <span />
        {header.map((key) => (
          <span key={key}>{t(`admin.users.columns.${key}`)}</span>
        ))}
        <span />
      </div>
      {groupUsers(users).map(({ section, users: rows }) => (
        <section key={section} aria-labelledby={`users-${section}`}>
          <GroupLabel className="!pb-1.5 !pt-5 lg:!pt-5">
            <span id={`users-${section}`}>{t(SECTION_LABEL[section])}</span>
            <span className="text-ink-icon">{rows.length}</span>
          </GroupLabel>
          <ul className="border-t border-line [&>li+li]:border-t [&>li+li]:border-line">
            {rows.map((user) => (
              <Row key={user.id} user={user} isSelf={user.id === currentUserId} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
