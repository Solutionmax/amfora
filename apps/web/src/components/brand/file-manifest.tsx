"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { getFileIcon } from "@/utils/file-icons";
import { formatFileSize } from "@/utils/format-file-size";
import { TILE_CLASS, type FileKind } from "./file-kind";

export interface ManifestItem {
  id: string;
  name: string;
  size?: number;
  kind: FileKind;
  subline?: ReactNode;
  icon?: ReactNode;
  onClick?: () => void;
  trailing?: ReactNode;
  progress?: number;
}

/** The file list as a manifest: type tile, name and subline, size in mono, dashed total line. */
export function FileManifest({
  items,
  total,
  compact = false,
  accentTiles = false,
  className,
}: {
  items: ManifestItem[];
  total?: { label: ReactNode; size?: number };
  compact?: boolean;
  /** One accent colour for every tile instead of a colour per file type. */
  accentTiles?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <ul className="m-0 flex list-none flex-col p-0">
        {items.map((item) => {
          const Icon = getFileIcon(item.name).icon;
          const row = (
            <>
              <span className={cn("tile", compact && "tile-sm", !accentTiles && TILE_CLASS[item.kind])}>
                {item.icon ?? <Icon className={compact ? "size-4" : "size-5"} strokeWidth={1.75} />}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink">{item.name}</span>
                {item.subline && <span className="block text-xs text-ink-3">{item.subline}</span>}
              </span>
              {item.trailing ?? (
                <span className="mono text-[13px] text-ink-2">
                  {item.size !== undefined ? formatFileSize(item.size) : ""}
                </span>
              )}
            </>
          );
          const columns = cn(
            "grid items-center gap-3.5",
            compact ? "grid-cols-[32px_minmax(0,1fr)_auto]" : "grid-cols-[40px_minmax(0,1fr)_auto]"
          );
          return (
            <li
              key={item.id}
              className={cn(columns, "border-b border-line last:border-b-0", compact ? "py-2" : "py-[11px]")}
            >
              {item.onClick ? (
                // The button is the row itself: without a box of its own it could not get the keyboard focus.
                <button
                  type="button"
                  onClick={item.onClick}
                  className={cn(
                    columns,
                    "col-span-full cursor-pointer rounded-[calc(var(--radius)-2px)] text-left outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35"
                  )}
                >
                  {row}
                </button>
              ) : (
                row
              )}
              {item.progress !== undefined && (
                <span className="col-span-full -mt-1 block h-[3px] overflow-hidden rounded-sm bg-surface-2">
                  <span
                    className="block h-full bg-primary transition-[width]"
                    style={{ width: `${Math.min(100, Math.max(0, item.progress))}%` }}
                  />
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {total && (
        <div className="mt-1 flex items-center justify-between border-t border-dashed border-line-2 pt-3.5 text-[13px] text-ink-3">
          <span>{total.label}</span>
          {total.size !== undefined && (
            <b className="mono text-sm font-medium text-ink">{formatFileSize(total.size)}</b>
          )}
        </div>
      )}
    </div>
  );
}
