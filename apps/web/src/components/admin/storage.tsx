import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { formatFileSize } from "@/utils/format-file-size";

/** From this share of the limit the amount turns to the warning colour. */
export const WARN_RATIO = 0.85;

export function isNearLimit(used: number, limit: number | null | undefined): boolean {
  return !!limit && limit > 0 && used / limit >= WARN_RATIO;
}

/** Used against the limit, with a thin bar. Without a limit only the amount. */
export function StorageCell({ used, limit, className }: { used: number; limit: number | null; className?: string }) {
  const t = useTranslations();
  const hasLimit = !!limit && limit > 0;
  const near = isNearLimit(used, limit);
  const percent = hasLimit ? Math.min(100, (used / limit) * 100) : 0;

  return (
    <span className={cn("grid gap-[5px]", className)}>
      <span className="flex items-baseline gap-[5px] text-[13px]">
        <b className={cn("font-semibold tabular-nums", near && "text-warn")}>{formatFileSize(used)}</b>
        <small className="text-[12px] text-ink-3">
          {hasLimit ? t("admin.storage.of", { size: formatFileSize(limit) }) : t("admin.storage.noLimit")}
        </small>
      </span>
      {hasLimit && (
        <span
          role="meter"
          aria-label={t("admin.storage.usedOf", { used: formatFileSize(used), size: formatFileSize(limit) })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
          className="block h-[3px] overflow-hidden rounded-full bg-line"
        >
          <i
            className={cn("block h-full rounded-full", near ? "bg-warn" : "bg-primary")}
            style={{ width: `${percent}%` }}
          />
        </span>
      )}
    </span>
  );
}

export interface BarPart {
  key: string;
  label: string;
  bytes: number;
  /** 0 to 100 */
  percent: number;
  className: string;
}

/** The three shades of the storage bar, the same as Stored on the dashboard. */
export const SHADES = {
  own: "bg-primary",
  shared: "bg-[color-mix(in_oklab,var(--primary)_52%,var(--surface))]",
  received: "bg-[color-mix(in_oklab,var(--primary)_24%,var(--surface))]",
  free: "bg-line",
} as const;

/** One bar in parts, with a line per part under it. */
export function PartsBar({ parts, label }: { parts: readonly BarPart[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="mb-1.5 mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full bg-line">
      {parts
        .filter((part) => part.percent > 0)
        .map((part) => (
          <i
            key={part.key}
            className={cn("block h-full rounded-[2px]", part.className)}
            style={{ width: `${part.percent}%` }}
          />
        ))}
    </div>
  );
}

export function Swatch({ className }: { className: string }) {
  return <i aria-hidden="true" className={cn("mr-[9px] inline-block size-2 rounded-[3px]", className)} />;
}
