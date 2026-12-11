"use client";

import { useTranslations } from "next-intl";

import { BigFigure, Ledger, type LedgerRow } from "@/components/calm/ledger";
import { SectionHeading } from "@/components/calm/section-heading";
import type { StorageUsage } from "@/http/endpoints/activity";
import { storageParts } from "@/lib/storage-usage";
import { formatFileSize } from "@/utils/format-file-size";
import type { DiskSpace } from "../types";
import { formatStorageSize } from "../utils/format-storage-size";

/** Tints of the accent only: own files, files in shares, received files. */
const OWN = "bg-primary";
const SHARED = "bg-[color-mix(in_oklab,var(--primary)_52%,var(--surface))]";
const RECEIVED = "bg-[color-mix(in_oklab,var(--primary)_24%,var(--surface))]";
const FREE = "bg-line";

function Bar({ parts, label }: { parts: { color: string; percent: number }[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="mb-1.5 mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full bg-line">
      {parts.map((part, index) => (
        <i key={index} className={`block h-full rounded-[2px] ${part.color}`} style={{ width: `${part.percent}%` }} />
      ))}
    </div>
  );
}

/** A member's own storage against their limit: one figure, one bar in three tints, and the split. */
function OwnStorage({ usage }: { usage: StorageUsage }) {
  const t = useTranslations("dashboard");
  const parts = storageParts(usage);
  const hasLimit = usage.limitBytes !== null && parts.usedPercent !== null;
  const split: LedgerRow[] = [
    { label: t("calm.storage.myFiles"), value: formatFileSize(parts.ownBytes), swatch: OWN },
    { label: t("calm.storage.inShares"), value: formatFileSize(parts.sharedBytes), swatch: SHARED },
    { label: t("calm.storage.received"), value: formatFileSize(usage.receivedBytes), swatch: RECEIVED },
  ];
  if (hasLimit) split.push({ label: t("overview.free"), value: formatFileSize(parts.freeBytes ?? 0), swatch: FREE });

  return (
    <>
      <BigFigure
        value={formatFileSize(usage.usedBytes)}
        unit={
          hasLimit
            ? t("calm.storage.ofLimit", { limit: formatFileSize(usage.limitBytes ?? 0) })
            : t("calm.storage.noLimit")
        }
      />
      {hasLimit && (
        <Bar
          label={t("calm.storage.barLabel", { percent: Math.round(parts.usedPercent ?? 0) })}
          parts={[
            { color: OWN, percent: parts.ownPercent ?? 0 },
            { color: SHARED, percent: parts.sharedPercent ?? 0 },
            { color: RECEIVED, percent: parts.receivedPercent ?? 0 },
          ]}
        />
      )}
      <Ledger rows={split} className={hasLimit ? undefined : "mt-4"} />
    </>
  );
}

/** An administrator sees the whole disk, as before. */
function DiskStorage({ disk }: { disk: DiskSpace | null }) {
  const t = useTranslations("dashboard");
  if (!disk) return <p className="mt-2 text-[13px] text-ink-3">{t("overview.storageUnknown")}</p>;
  const percent = disk.diskSizeGB > 0 ? Math.min(100, (disk.diskUsedGB / disk.diskSizeGB) * 100) : 0;

  return (
    <>
      <BigFigure
        value={formatStorageSize(disk.diskUsedGB)}
        unit={t("calm.storage.ofLimit", { limit: formatStorageSize(disk.diskSizeGB) })}
      />
      <Bar label={t("calm.storage.barLabel", { percent: Math.round(percent) })} parts={[{ color: OWN, percent }]} />
      <Ledger
        rows={[
          { label: t("overview.used"), value: formatStorageSize(disk.diskUsedGB), swatch: OWN },
          { label: t("overview.free"), value: formatStorageSize(disk.diskAvailableGB), swatch: FREE },
        ]}
      />
    </>
  );
}

/** The quiet right column: what you have stored and three plain counts. */
export function StoredOverview({
  usage,
  disk,
  files,
  folders,
  openShares,
  openLinks,
}: {
  /** A member's own use; null for an administrator, who sees the disk. */
  usage: StorageUsage | null;
  disk: DiskSpace | null;
  files: number;
  folders: number;
  openShares: number;
  openLinks: number | null;
}) {
  const t = useTranslations("dashboard.overview");

  return (
    <section aria-labelledby="dashboard-stored">
      <SectionHeading title={<span id="dashboard-stored">{t("stored")}</span>} href="/files" linkLabel={t("myFiles")} />
      {usage ? <OwnStorage usage={usage} /> : <DiskStorage disk={disk} />}
      <Ledger
        gap
        rows={[
          { label: t("files"), value: t("filesValue", { files, folders }) },
          { label: t("openShares"), value: openShares },
          { label: t("receiveLinks"), value: openLinks === null ? "-" : t("receiveLinksValue", { count: openLinks }) },
        ]}
      />
    </section>
  );
}
