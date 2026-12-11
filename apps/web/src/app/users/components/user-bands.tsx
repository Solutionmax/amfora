"use client";

import {
  IconDots,
  IconFingerprint,
  IconLogin2,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlus,
  IconShieldLock,
  IconUsersGroup,
} from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";

import { RadioRows } from "@/components/admin/choices";
import { LimitChoice } from "@/components/admin/limit-choice";
import { Band, Ledger, QuietAction } from "@/components/admin/parts";
import { fullName } from "@/components/admin/people";
import { Button } from "@/components/ui/button";
import { LineList, LineRow } from "@/components/ui/line-list";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AdminGroup, UserOverview } from "@/http/endpoints/admin";
import { formatFileSize } from "@/utils/format-file-size";
import { useWhenText } from "../lib/use-when-text";

type Overview = UserOverview;

export function ProfileBand({ overview, onEdit }: { overview: Overview; onEdit: () => void }) {
  const t = useTranslations();
  const { user } = overview;

  return (
    <Band title={t("admin.users.detail.profile.title")} description={t("admin.users.detail.profile.description")}>
      <div>
        <Ledger
          labelWidth={110}
          rows={[
            { key: "name", label: t("admin.users.detail.profile.name"), value: fullName(user) },
            { key: "username", label: t("admin.users.detail.profile.username"), value: `@${user.username}` },
            { key: "email", label: t("admin.users.detail.profile.email"), value: user.email },
          ]}
        />
        <div className="mt-2.5">
          <QuietAction tone="primary" onClick={onEdit}>
            {t("admin.users.detail.profile.edit")}
          </QuietAction>
        </div>
      </div>
    </Band>
  );
}

export function RoleBand({
  overview,
  isSelf,
  onChange,
}: {
  overview: Overview;
  isSelf: boolean;
  onChange: (isAdmin: boolean) => void;
}) {
  const t = useTranslations();

  return (
    <Band title={t("admin.users.detail.role.title")} description={t("admin.users.detail.role.description")}>
      <RadioRows
        label={t("admin.users.detail.role.title")}
        value={overview.user.isAdmin ? "admin" : "user"}
        disabled={isSelf}
        onChange={(value) => onChange(value === "admin")}
        className="gap-3"
        choices={[
          { value: "user", title: t("admin.users.detail.role.user"), sub: t("admin.users.detail.role.userHint") },
          { value: "admin", title: t("admin.users.detail.role.admin"), sub: t("admin.users.detail.role.adminHint") },
        ]}
      />
      {isSelf && <p className="text-[12.5px] text-ink-3">{t("admin.users.detail.role.self")}</p>}
    </Band>
  );
}

export function LimitBand({
  overview,
  onSave,
}: {
  overview: Overview;
  onSave: (bytes: number | null) => Promise<unknown>;
}) {
  const t = useTranslations();
  const { storage } = overview;
  const inherited = storage.groupLimitBytes ?? storage.defaultLimitBytes;
  const sameSub = storage.groupLimitBytes
    ? t("admin.users.detail.limit.fromGroups", { size: formatFileSize(inherited) })
    : storage.defaultLimitBytes > 0
      ? t("admin.users.detail.limit.fromSettings", { size: formatFileSize(inherited) })
      : t("admin.users.detail.limit.noDefault");

  return (
    <Band title={t("admin.users.detail.limit.title")} description={t("admin.users.detail.limit.description")}>
      <LimitChoice
        label={t("admin.users.detail.limit.title")}
        bytes={storage.ownLimitBytes}
        same={{ title: t("admin.users.detail.limit.same"), sub: sameSub }}
        own={{ title: t("admin.users.detail.limit.own"), sub: t("admin.users.detail.limit.ownHint") }}
        onSave={onSave}
      />
    </Band>
  );
}

export function GroupsBand({
  overview,
  groups,
  onAdd,
  onRemove,
}: {
  overview: Overview;
  groups: readonly AdminGroup[];
  onAdd: (groupId: string) => void;
  onRemove: (groupId: string) => void;
}) {
  const t = useTranslations();
  const inGroups = new Set(overview.groups.map((group) => group.id));
  const others = groups.filter((group) => !inGroups.has(group.id));

  return (
    <Band title={t("admin.users.detail.groups.title")} description={t("admin.users.detail.groups.description")}>
      <div>
        {overview.groups.length > 0 ? (
          <LineList className="-mt-3">
            {overview.groups.map((group) => (
              <LineRow
                key={group.id}
                icon={<IconUsersGroup strokeWidth={1.8} />}
                title={group.name}
                sub={t("admin.groups.memberCount", { count: group.memberCount })}
              >
                <QuietAction
                  onClick={() => onRemove(group.id)}
                  label={t("admin.users.detail.groups.takeOutOf", { group: group.name })}
                >
                  {t("admin.groups.takeOut")}
                </QuietAction>
              </LineRow>
            ))}
          </LineList>
        ) : (
          <p className="text-[13px] text-ink-3">{t("admin.users.detail.groups.none")}</p>
        )}
        {others.length > 0 && (
          <Select value="" onValueChange={onAdd}>
            <SelectTrigger
              aria-label={t("admin.users.detail.groups.add")}
              className="mt-2 h-8 w-auto gap-1.5 border-0 bg-transparent px-0 text-[13px] font-semibold text-primary shadow-none hover:underline dark:bg-transparent [&>svg:last-child]:hidden"
            >
              <IconPlus className="size-[15px] text-primary" aria-hidden="true" />
              <SelectValue placeholder={t("admin.users.detail.groups.add")} />
            </SelectTrigger>
            <SelectContent>
              {others.map((group) => (
                <SelectItem key={group.id} value={group.id}>
                  {group.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </Band>
  );
}

export function SignInBand({
  overview,
  onNewPassword,
  onResetTwoStep,
}: {
  overview: Overview;
  onNewPassword: () => void;
  onResetTwoStep: () => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const when = useWhenText();
  const { signIn } = overview;
  const day = (iso: string) => format.dateTime(new Date(iso), { day: "numeric", month: "short" });

  const passkeys =
    signIn.passkeys.length === 0
      ? t("admin.users.detail.signIn.none")
      : [
          String(signIn.passkeys.length),
          ...signIn.passkeys.slice(0, 2).map((key) => key.name),
          signIn.passkeys[0]?.lastUsedAt
            ? t("admin.users.detail.signIn.used", { when: when(signIn.passkeys[0].lastUsedAt).toLowerCase() })
            : null,
        ]
          .filter(Boolean)
          .join(", ");
  const providers =
    signIn.providers.length === 0
      ? t("admin.users.detail.signIn.none")
      : signIn.providers
          .map((provider) =>
            t("admin.users.detail.signIn.linked", { name: provider.name, day: day(provider.linkedAt) })
          )
          .join(", ");

  return (
    <Band title={t("admin.users.detail.signIn.title")} description={t("admin.users.detail.signIn.description")}>
      <LineList className="-my-3">
        <LineRow
          icon={<IconDots strokeWidth={1.8} />}
          title={t("admin.users.detail.signIn.password")}
          sub={
            signIn.hasPassword
              ? t("admin.users.detail.signIn.passwordSet")
              : t("admin.users.detail.signIn.passwordNone")
          }
        >
          <QuietAction onClick={onNewPassword}>{t("admin.users.detail.signIn.newPassword")}</QuietAction>
        </LineRow>
        <LineRow
          icon={<IconShieldLock strokeWidth={1.8} />}
          title={t("admin.users.detail.signIn.twoStep")}
          sub={
            signIn.twoFactorEnabled
              ? t("admin.users.detail.signIn.twoStepOn")
              : t("admin.users.detail.signIn.twoStepOff")
          }
        >
          {signIn.twoFactorEnabled && (
            <QuietAction onClick={onResetTwoStep}>{t("admin.users.detail.signIn.reset")}</QuietAction>
          )}
        </LineRow>
        <LineRow
          icon={<IconFingerprint strokeWidth={1.8} />}
          title={t("admin.users.detail.signIn.passkeys")}
          sub={passkeys}
        />
        <LineRow
          icon={<IconLogin2 strokeWidth={1.8} />}
          title={t("admin.users.detail.signIn.external")}
          sub={providers}
        />
      </LineList>
    </Band>
  );
}

export function AccountBand({
  overview,
  isSelf,
  onToggleActive,
  onDelete,
}: {
  overview: Overview;
  isSelf: boolean;
  onToggleActive: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations();
  const { user } = overview;

  return (
    <Band title={t("admin.users.detail.account.title")} description={t("admin.users.detail.account.description")}>
      <div className="grid gap-3.5">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
          <Button type="button" variant="outline" size="sm" disabled={isSelf} onClick={onToggleActive}>
            {user.isActive ? <IconPlayerPause aria-hidden="true" /> : <IconPlayerPlay aria-hidden="true" />}
            {user.isActive ? t("admin.users.detail.account.deactivate") : t("admin.users.detail.account.activate")}
          </Button>
          <span className="text-[12.5px] text-ink-3">
            {user.isActive
              ? t("admin.users.detail.account.deactivateHint")
              : t("admin.users.detail.account.activateHint")}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
          <QuietAction tone="warn" disabled={isSelf} onClick={onDelete}>
            {t("admin.users.detail.account.delete", { name: fullName(user) })}
          </QuietAction>
          <span className="text-[12.5px] text-ink-3">{t("admin.users.detail.account.deleteHint")}</span>
        </div>
        {isSelf && <p className="text-[12.5px] text-ink-3">{t("admin.users.detail.account.self")}</p>}
      </div>
    </Band>
  );
}
