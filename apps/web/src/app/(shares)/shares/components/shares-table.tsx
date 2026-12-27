"use client";

import {
  IconCopy,
  IconDownload,
  IconExternalLink,
  IconPencil,
  IconQrcode,
  IconShare,
  IconTrash,
} from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";

import { Cell, DataRow, DataTable, DataTableHead, HeadCell, NameCell, RowActions } from "@/components/calm/data-table";
import { SelectionRow } from "@/components/calm/selection-row";
import { ItemMenu, type MenuEntry } from "@/components/files/item-menu";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Share } from "@/http/endpoints/shares/types";
import { cn } from "@/lib/utils";
import { shareEnd, topLevelItems } from "../lib/share-list";

/** Every row is its own grid, so the tracks are fixed. Phone: name and the copy button. */
const COLUMNS =
  "[--share-cols:20px_minmax(0,1fr)_36px] sm:[--share-cols:20px_minmax(0,1fr)_72px_100px_104px] lg:[--share-cols:20px_minmax(0,1fr)_112px_72px_84px_112px_136px]";

export interface ShareRowActions {
  onOpen: (share: Share) => void;
  onCopyLink: (share: Share) => void;
  onShowQr: (share: Share) => void;
  onDownloadAll: (share: Share) => void;
  onDelete: (share: Share) => void;
}

/** "2 files", "1 folder", "1 folder, 2 files". */
function useItemsLabel() {
  const t = useTranslations("shares.calm");
  return (share: Share) => {
    const { folders, files } = topLevelItems({ folders: share.folders ?? [], files: share.files ?? [] });
    const parts = [
      folders.length > 0 ? t("folderCount", { count: folders.length }) : null,
      files.length > 0 || folders.length === 0 ? t("fileCount", { count: files.length }) : null,
    ];
    return parts.filter(Boolean).join(", ");
  };
}

function useEndLabel() {
  const t = useTranslations("shares.calm");
  const format = useFormatter();
  return (share: Share, now: Date) => {
    const end = shareEnd(share, now);
    if (end === "usedUp") return { text: t("ends.usedUp"), end };
    if (!share.expiration || end === "none") return { text: t("ends.none"), end };
    const ends = new Date(share.expiration);
    if (end === "ended") {
      return { text: t("ends.ended", { date: format.dateTime(ends, { day: "numeric", month: "short" }) }), end };
    }
    if (end === "today" || end === "tomorrow") return { text: t(`ends.${end}`), end };
    return { text: format.dateTime(ends, { day: "numeric", month: "short", year: "numeric" }), end };
  };
}

/** One list of the shares you made: name and link, files, views, downloads, end date. Ended ones are grey. */
export function SharesTable({
  shares,
  selected,
  onToggle,
  onToggleAll,
  onClear,
  onBulkDownload,
  onBulkDelete,
  activeId,
  actions,
}: {
  shares: Share[];
  selected: ReadonlySet<string>;
  onToggle: (id: string, checked: boolean) => void;
  onToggleAll: (checked: boolean) => void;
  onClear: () => void;
  onBulkDownload: (shares: Share[]) => void;
  onBulkDelete: (shares: Share[]) => void;
  activeId: string | null;
  actions: ShareRowActions;
}) {
  const t = useTranslations();
  const itemsLabel = useItemsLabel();
  const endLabel = useEndLabel();
  const now = new Date();
  const host = typeof window === "undefined" ? "" : window.location.host;
  const chosen = shares.filter((share) => selected.has(share.id));

  const menu = (share: Share): MenuEntry[] => {
    const alias = share.alias?.alias;
    return [
      { key: "edit", label: t("shares.calm.edit"), icon: IconPencil, onSelect: () => actions.onOpen(share) },
      ...(alias
        ? [
            {
              key: "copy",
              label: t("shares.calm.copyLink"),
              icon: IconCopy,
              onSelect: () => actions.onCopyLink(share),
            },
            { key: "qr", label: t("shares.calm.qrCode"), icon: IconQrcode, onSelect: () => actions.onShowQr(share) },
            {
              key: "open",
              label: t("shares.calm.openLink"),
              icon: IconExternalLink,
              onSelect: () => window.open(`/s/${alias}`, "_blank", "noopener,noreferrer"),
            },
          ]
        : []),
      ...(share.files?.length
        ? [
            {
              key: "download",
              label: t("shares.calm.downloadAll"),
              icon: IconDownload,
              onSelect: () => actions.onDownloadAll(share),
            },
          ]
        : []),
      {
        key: "delete",
        label: t("shares.calm.deleteShare"),
        icon: IconTrash,
        onSelect: () => actions.onDelete(share),
        destructive: true,
      },
    ];
  };

  return (
    <DataTable columns="var(--share-cols)" label={t("shares.pageTitle")} className={COLUMNS}>
      {chosen.length > 0 ? (
        <SelectionRow
          count={chosen.length}
          total={shares.length}
          onToggleAll={onToggleAll}
          onClear={onClear}
          actions={[
            {
              key: "download",
              icon: IconDownload,
              label: t("shares.calm.downloadSelected"),
              onClick: () => onBulkDownload(chosen),
            },
            {
              key: "delete",
              icon: IconTrash,
              label: t("shares.calm.deleteSelected"),
              onClick: () => onBulkDelete(chosen),
            },
          ]}
        />
      ) : (
        <DataTableHead className="max-sm:hidden">
          <HeadCell sr>
            <Checkbox
              checked={false}
              onCheckedChange={(checked) => onToggleAll(checked === true)}
              aria-label={t("shares.calm.selectAll")}
            />
          </HeadCell>
          <HeadCell>{t("shares.calm.columns.name")}</HeadCell>
          <HeadCell className="max-lg:hidden">{t("shares.calm.files")}</HeadCell>
          <HeadCell>{t("shares.calm.views")}</HeadCell>
          <HeadCell className="max-lg:hidden">{t("shares.calm.columns.downloads")}</HeadCell>
          <HeadCell>{t("shares.calm.columns.ends")}</HeadCell>
          <HeadCell sr className="max-sm:hidden">
            {t("shares.calm.moreActions")}
          </HeadCell>
        </DataTableHead>
      )}

      {shares.map((share) => {
        const name = share.name || t("shares.calm.untitled");
        const alias = share.alias?.alias;
        const maxViews = share.security?.maxViews ?? null;
        const views = maxViews ? `${share.views} ${t("shares.calm.viewsOf", { max: maxViews })}` : share.views;
        const end = endLabel(share, now);
        const isEnded = end.end === "ended" || end.end === "usedUp";
        const isSoon = end.end === "today" || end.end === "tomorrow";
        const note = share.group
          ? t("shares.calm.onlyGroup", { name: share.group.name })
          : share.security?.hasPassword
            ? t("shares.calm.withPassword")
            : null;
        const desktopSub = (
          <span className="font-mono text-[12px]">
            {alias ? `${host}/s/${alias}` : t("shares.calm.noLink")}
            {note && <span className="font-sans text-[12.5px]"> · {note}</span>}
          </span>
        );
        const phoneSub = [itemsLabel(share), t("shares.calm.viewsCount", { count: share.views }), end.text].join(" · ");

        return (
          <DataRow
            key={share.id}
            selected={selected.has(share.id)}
            active={activeId === share.id}
            dim={isEnded}
            onOpen={() => actions.onOpen(share)}
            openLabel={name}
          >
            <span role="cell">
              <Checkbox
                checked={selected.has(share.id)}
                onCheckedChange={(checked) => onToggle(share.id, checked === true)}
                aria-label={t("sharesTable.selectShare", { shareName: name })}
              />
            </span>
            <NameCell
              icon={<IconShare />}
              title={name}
              sub={
                <>
                  <span className="max-sm:hidden">{desktopSub}</span>
                  <span className="sm:hidden">{phoneSub}</span>
                </>
              }
            />
            <Cell className="max-lg:hidden">{itemsLabel(share)}</Cell>
            <Cell className="max-sm:hidden">{views}</Cell>
            <Cell className="max-lg:hidden">{share.downloads ?? 0}</Cell>
            <Cell
              quiet={isEnded}
              className={cn("max-sm:hidden", isSoon && "font-semibold text-warn", !isEnded && !isSoon && "text-ink-2")}
            >
              {end.text}
            </Cell>
            <RowActions
              reveal={
                alias && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="sm:hidden"
                      aria-label={t("shares.calm.copyLinkOf", { name })}
                      onClick={() => actions.onCopyLink(share)}
                    >
                      <IconCopy />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="max-lg:hidden"
                      aria-label={t("shares.calm.copyLinkOf", { name })}
                      onClick={() => actions.onCopyLink(share)}
                    >
                      <IconCopy />
                      {t("shares.calm.copyLink")}
                    </Button>
                  </>
                )
              }
            >
              <ItemMenu
                className="max-sm:hidden"
                entries={menu(share)}
                label={t("shares.calm.moreActionsFor", { name })}
              />
            </RowActions>
          </DataRow>
        );
      })}
    </DataTable>
  );
}
