"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  IconCircleCheck,
  IconDownload,
  IconExternalLink,
  IconRefresh,
  IconShieldExclamation,
} from "@tabler/icons-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import type { CornerNotice, UpdateStatus } from "@/http/endpoints/update";
import { DEFAULT_BRAND } from "@/lib/brand";
import { updatedWhen } from "@/lib/update-notices";
import { cn } from "@/lib/utils";

/** What the host runs to update a Docker install without the updater; a command, so never translated. */
const DOCKER_COMMAND = "docker compose pull && docker compose up -d";
const DOCS_URL = `${DEFAULT_BRAND.url}docs/#updating`;
/** Where "See what changed" opens Settings, General, Version: the waiting release or the one that runs. */
export const NOTES_WAITING = "/settings/general#update-notes";
export const NOTES_RUNNING = "/settings/general#running-notes";

// A notice slides in the first time it shows, not again on every page the menu is drawn on.
const appeared = new Set<string>();

interface UpdateNoticeProps {
  notice: CornerNotice;
  status: UpdateStatus;
  isStarting: boolean;
  isLeaving: boolean;
  onInstall: () => void;
  onHide: () => void;
}

const ICON = {
  required: IconShieldExclamation,
  recommended: IconShieldExclamation,
  available: IconRefresh,
  updated: IconCircleCheck,
} as const;

const BUTTON = { required: "danger", recommended: "pri", available: "out" } as const;

function useUpdatedLine(at: string | undefined): string | null {
  const t = useTranslations("updates.corner");
  const format = useFormatter();
  const locale = useLocale();
  if (!at) return null;

  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return null;

  const when = updatedWhen(date, new Date());
  if (!when) return t("updatedOn", { date: format.dateTime(date, { dateStyle: "long" }) });

  const day = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-when.days, "day");
  return t("updatedAt", { day, time: format.dateTime(date, { timeStyle: "short" }) });
}

/**
 * One notice in the corner, as drawn in the mockup of 18 Dec: the levels of the Pharos banner
 * plus a green one after an update. Red has no cross; the others hide until the next release.
 */
export function UpdateNotice({ notice, status, isStarting, isLeaving, onInstall, onHide }: UpdateNoticeProps) {
  const t = useTranslations();
  const key = `${notice.level}:${notice.version}`;
  const [isNew] = useState(() => !appeared.has(key));
  const updatedLine = useUpdatedLine(notice.level === "updated" ? status.updated?.at : undefined);

  useEffect(() => {
    appeared.add(key);
  }, [key]);

  const { level, version } = notice;
  const Icon = ICON[level];
  const security = level === "required" || level === "recommended" ? status.security : null;
  const running = t("updates.corner.running", { version: status.currentVersion ?? "?" });
  const isManual = level !== "updated" && !status.canApply;

  const kicker = t(`updates.corner.kicker.${level}`);
  const title = (() => {
    if (level === "updated") return t("updates.corner.titleUpdated", { version });
    if (security) return t("updates.corner.titleSecurity", { version, severity: security.severity });
    return t("updates.corner.titleAvailable", { version });
  })();

  const text: ReactNode =
    level === "updated" ? (
      updatedLine
    ) : (
      <>
        {security && `${security.summary} `}
        {running}
        {isManual && level === "required" && (
          <>
            {" "}
            {t("updates.corner.dockerHost")} <code>{DOCKER_COMMAND}</code>
          </>
        )}
      </>
    );

  const seeChanges = (
    <Link
      href={level === "updated" ? NOTES_RUNNING : NOTES_WAITING}
      onClick={level === "updated" ? onHide : undefined}
      className="upd-more"
    >
      {t("updates.corner.seeChanges")}
    </Link>
  );

  const action =
    level === "updated" ? null : isManual ? (
      <a href={DOCS_URL} target="_blank" rel="noopener noreferrer" className="upd-more">
        {t("updates.corner.howTo")}
        <IconExternalLink aria-hidden="true" />
      </a>
    ) : (
      <button type="button" className={cn("upd-btn", BUTTON[level])} disabled={isStarting} onClick={onInstall}>
        <IconDownload aria-hidden="true" />
        {t("admin.settings.version.install", { version })}
      </button>
    );

  const hideLabel = level === "updated" ? t("common.close") : t("updates.corner.hide");

  return (
    <section
      className={cn("upd", isNew && "is-new", isLeaving && "is-leaving")}
      data-level={level}
      data-testid="update-notice"
      role={level === "required" ? "alert" : "status"}
      aria-label={kicker}
    >
      <span className="upd-ic" aria-hidden="true">
        <Icon strokeWidth={1.8} />
      </span>
      <div className="upd-b">
        <span className="upd-k">{kicker}</span>
        <strong className="upd-t">{title}</strong>
        {text && <p className="upd-s">{text}</p>}
        <div className="upd-a">
          {action}
          {seeChanges}
        </div>
      </div>
      {notice.dismissId && (
        <button type="button" className="upd-x" aria-label={hideLabel} title={hideLabel} onClick={onHide}>
          ×
        </button>
      )}
    </section>
  );
}
