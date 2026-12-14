"use client";

import { useMemo, type ReactNode } from "react";
import { IconDownload, IconShare } from "@tabler/icons-react";
import { useNow, useTranslations } from "next-intl";

import { DataRow, DataTable, DataTableHead, HeadCell, RowActions } from "@/components/calm/data-table";
import { SelectionRow } from "@/components/calm/selection-row";
import { CapioTag } from "@/components/capio/capio-mark";
import { useLinkLabel } from "@/components/capio/use-link-label";
import { FileTypeIcon, FolderIcon } from "@/components/files/file-type-icon";
import { fileMenuEntries, folderMenuEntries, ItemMenu } from "@/components/files/item-menu";
import { isScanBlocked, ScanLine, type ScanStatus } from "@/components/files/scan-status";
import { fileSelectionActions, selectedBytes } from "@/components/files/selection-actions";
import { useAddedLabel } from "@/components/files/use-added-label";
import { useItemSelection } from "@/components/files/use-item-selection";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useDragDrop } from "@/hooks/use-drag-drop";
import { linkState } from "@/lib/capio";
import { cn } from "@/lib/utils";
import { formatFileSize } from "@/utils/format-file-size";

interface File {
  id: string;
  name: string;
  description?: string;
  extension: string;
  size: number;
  objectName: string;
  downloads?: number;
  scanStatus?: ScanStatus | null;
  scanDetail?: string | null;
  source?: string | null;
  keepAfterLink?: boolean;
  userId: string;
  folderId?: string;
  createdAt: string;
  updatedAt: string;
}

interface Folder {
  id: string;
  name: string;
  description?: string;
  objectName: string;
  parentId?: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  totalSize?: string;
  _count?: {
    files: number;
    children: number;
  };
}

/** A share as the Shared column needs it. */
export interface ItemShare {
  id: string;
  name: string | null;
  /** "capio" for a link Capio made: the column then tells how long it stays open. */
  source?: string | null;
  createdAt?: string;
  expiration?: string | null;
}

interface FilesTableProps {
  files: File[];
  folders?: Folder[];
  onPreview?: (file: File) => void;
  onRename?: (file: File) => void;
  onDownload: (objectName: string, fileName: string) => void;
  onShare?: (file: File) => void;
  onDelete?: (file: File) => void;
  onBulkDelete?: (files: File[], folders: Folder[]) => void;
  onBulkShare?: (files: File[], folders: Folder[]) => void;
  onBulkDownload?: (files: File[], folders: Folder[]) => void;
  onBulkMove?: (files: File[], folders: Folder[]) => void;
  setClearSelectionCallback?: (callback: () => void) => void;
  onNavigateToFolder?: (folderId: string) => void;
  onRenameFolder?: (folder: Folder) => void;
  onDeleteFolder?: (folder: Folder) => void;
  onShareFolder?: (folder: Folder) => void;
  onDownloadFolder?: (folderId: string, folderName: string) => Promise<void>;
  onMoveFolder?: (folder: Folder) => void;
  onMoveFile?: (file: File) => void;
  /** Enables dragging rows onto folder rows. */
  onImmediateUpdate?: (itemId: string, itemType: "file" | "folder", newParentId: string | null) => void;
  onRefresh?: () => Promise<void>;
  /** The shares each file or folder is in, for the Shared column. */
  sharesByItem?: Map<string, ItemShare[]>;
  /** The file open in the side panel: its row stays marked. */
  openFileId?: string | null;
  /** The side panel takes room: the Added column steps aside. */
  isCompact?: boolean;
}

/**
 * Phone: name and menu. Small: tick, name, size, actions. Large: also Added and Shared;
 * with the side panel open Added steps aside.
 */
// Fixed tracks: every row is its own grid, so only fixed widths keep the columns in line.
const COLUMNS =
  "[--file-cols:20px_minmax(0,1fr)_36px] sm:[--file-cols:20px_minmax(0,1fr)_84px_104px] lg:[--file-cols:20px_minmax(0,1fr)_84px_116px_190px_104px]";
const COLUMNS_COMPACT =
  "[--file-cols:20px_minmax(0,1fr)_36px] sm:[--file-cols:20px_minmax(0,1fr)_84px_104px] lg:[--file-cols:20px_minmax(0,1fr)_76px_160px_104px]";

function sharedLabel(shares: ItemShare[] | undefined, t: ReturnType<typeof useTranslations>): string | null {
  if (!shares || shares.length === 0) return null;
  if (shares.length === 1) return shares[0].name || t("untitledShare");
  return t("inShares", { count: shares.length });
}

/** The newest link Capio made for a file, as the Capio page shows it: "Link open, 6d 23h left". */
function useCapioLinkLabel(shares: ItemShare[] | undefined, keepAfterLink: boolean | undefined): string | null {
  const now = useNow({ updateInterval: 60_000 });
  const linkLabel = useLinkLabel();
  const link = shares
    ?.filter((share) => share.source === "capio" && share.createdAt)
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))[0];
  if (!link?.createdAt) return null;
  const state = linkState(
    {
      keepAfterLink: keepAfterLink ?? false,
      link: { alias: null, createdAt: link.createdAt, expiration: link.expiration ?? null },
    },
    now
  );
  return linkLabel(state);
}

/** "Brand kit for agencies" for one share, "In 2 shares" for more; how long a link from Capio stays open. */
function SharedCell({ shares, keepAfterLink }: { shares: ItemShare[] | undefined; keepAfterLink?: boolean }) {
  const t = useTranslations("files.calm");
  const label = useCapioLinkLabel(shares, keepAfterLink) ?? sharedLabel(shares, t);
  return (
    <span role="cell" className={"row-cell hidden min-w-0 items-center gap-2 text-[13px] text-ink-2 lg:flex"}>
      {label && (
        <>
          <IconShare aria-hidden="true" className="size-[13px] shrink-0 text-ink-icon" stroke={1.8} />
          <span className="truncate">{label}</span>
        </>
      )}
    </span>
  );
}

function NameBlock({
  icon,
  title,
  tag,
  sub,
  phoneSub,
  extra,
}: {
  icon: ReactNode;
  title: string;
  /** After the name, for example "Capio" on a file that came from it. */
  tag?: ReactNode;
  sub?: ReactNode;
  phoneSub: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <span role="cell" className="flex min-w-0 items-center gap-3.5">
      <span aria-hidden="true" className="grid shrink-0 place-items-center text-ink-icon">
        {icon}
      </span>
      <span className="min-w-0">
        <b className="row-title flex min-w-0 items-center text-[14.5px] font-semibold" title={title}>
          <span className="truncate">{title}</span>
          {tag}
        </b>
        {sub && <small className="block truncate text-[12.5px] text-ink-3 max-sm:hidden">{sub}</small>}
        <small className="block truncate text-[12.5px] text-ink-3 sm:hidden">{phoneSub}</small>
        {extra}
      </span>
    </span>
  );
}

/** The file list: tick, grey type icon, name with a quiet line, size, added, shared, and the row actions. */
export function FilesTable({
  files,
  folders = [],
  onPreview,
  onRename,
  onDownload,
  onShare,
  onDelete,
  onBulkDelete,
  onBulkShare,
  onBulkDownload,
  onBulkMove,
  setClearSelectionCallback,
  onNavigateToFolder,
  onRenameFolder,
  onDeleteFolder,
  onShareFolder,
  onDownloadFolder,
  onMoveFolder,
  onMoveFile,
  onImmediateUpdate,
  onRefresh,
  sharesByItem,
  openFileId,
  isCompact = false,
}: FilesTableProps) {
  const t = useTranslations();
  const added = useAddedLabel();
  const selection = useItemSelection(files, folders, setClearSelectionCallback);
  const canDrag = !!onImmediateUpdate;

  const dnd = useDragDrop({
    onRefresh,
    onImmediateUpdate,
    selectedFiles: selection.selectedFiles,
    selectedFolders: selection.selectedFolders,
    files,
    folders,
  });
  const draggedIds = useMemo(() => new Set(dnd.draggedItems.map((item) => item.id)), [dnd.draggedItems]);

  const fileHandlers = { onPreview, onRename, onMoveFile, onDownload, onShare, onDelete };
  const folderHandlers = {
    onNavigateToFolder,
    onRenameFolder,
    onMoveFolder,
    onDownloadFolder,
    onShareFolder,
    onDeleteFolder,
  };

  const bulk = (action?: (files: File[], folders: Folder[]) => void, opts: { skipBlocked?: boolean } = {}) =>
    action
      ? () =>
          action(
            opts.skipBlocked
              ? selection.selected.files.filter((file) => !isScanBlocked(file))
              : selection.selected.files,
            selection.selected.folders
          )
      : undefined;

  const itemsMeta = (folder: Folder) =>
    t("files.calm.folderItems", { count: (folder._count?.files ?? 0) + (folder._count?.children ?? 0) });
  const phoneLine = (...parts: (string | null)[]) => parts.filter(Boolean).join(" · ");
  const inShares = (id: string) => {
    const count = sharesByItem?.get(id)?.length ?? 0;
    return count > 0 ? t("files.calm.inSharesShort", { count }) : null;
  };

  return (
    <DataTable
      columns="var(--file-cols)"
      label={t("filesTable.ariaLabel")}
      className={isCompact ? COLUMNS_COMPACT : COLUMNS}
    >
      {selection.count > 0 ? (
        <SelectionRow
          count={selection.count}
          total={files.length + folders.length}
          meta={formatFileSize(selectedBytes(selection.selected.files, selection.selected.folders))}
          onToggleAll={selection.selectAll}
          onClear={selection.clear}
          actions={fileSelectionActions(t, {
            onShare: bulk(onBulkShare, { skipBlocked: true }),
            onDownload: bulk(onBulkDownload, { skipBlocked: true }),
            onMove: bulk(onBulkMove),
            onDelete: bulk(onBulkDelete),
          })}
        />
      ) : (
        <DataTableHead className="max-sm:hidden">
          <HeadCell sr>
            <Checkbox
              checked={false}
              onCheckedChange={(checked) => selection.selectAll(checked === true)}
              aria-label={t("filesTable.selectAll")}
            />
          </HeadCell>
          <HeadCell>{t("files.calm.columns.name")}</HeadCell>
          <HeadCell>{t("files.calm.columns.size")}</HeadCell>
          <HeadCell className={isCompact ? "hidden" : "max-lg:hidden"}>{t("files.calm.columns.added")}</HeadCell>
          <HeadCell className="max-lg:hidden">{t("files.calm.columns.shared")}</HeadCell>
          <HeadCell sr>{t("filesTable.columns.actions")}</HeadCell>
        </DataTableHead>
      )}

      {folders.map((folder) => {
        const isSelected = selection.selectedFolders.has(folder.id);
        const target = { id: folder.id, type: "folder" as const, name: folder.name };
        const isDropTarget = dnd.dragOverTarget?.id === folder.id && !draggedIds.has(folder.id);
        const size = folder.totalSize ? formatFileSize(Number(folder.totalSize)) : "-";

        return (
          <DataRow
            key={folder.id}
            selected={isSelected}
            onOpen={() => onNavigateToFolder?.(folder.id)}
            openLabel={folder.name}
            className={cn(isDropTarget && "bg-primary-soft", draggedIds.has(folder.id) && "opacity-50")}
            draggable={canDrag}
            onDragStart={canDrag ? (e) => dnd.handleDragStart(e, target) : undefined}
            onDragEnd={canDrag ? dnd.handleDragEnd : undefined}
            onDragOver={canDrag ? (e) => dnd.handleDragOver(e, target) : undefined}
            onDragLeave={canDrag ? dnd.handleDragLeave : undefined}
            onDrop={canDrag ? (e) => dnd.handleDrop(e, target) : undefined}
          >
            <span role="cell">
              <Checkbox
                checked={isSelected}
                onCheckedChange={(checked) => selection.toggleFolder(folder.id, checked === true)}
                aria-label={t("files.calm.selectItem", { name: folder.name })}
              />
            </span>
            <NameBlock
              icon={<FolderIcon />}
              title={folder.name}
              sub={folder.description || itemsMeta(folder)}
              phoneSub={phoneLine(itemsMeta(folder), size, inShares(folder.id))}
            />
            <span role="cell" className="row-cell truncate text-[13px] tabular-nums text-ink-2 max-sm:hidden">
              {size}
            </span>
            <span
              role="cell"
              className={cn("row-cell truncate text-[13px] text-ink-3", isCompact ? "hidden" : "max-lg:hidden")}
            >
              {added(folder.createdAt)}
            </span>
            <SharedCell shares={sharesByItem?.get(folder.id)} />
            <RowActions>
              <ItemMenu
                entries={folderMenuEntries(folder, folderHandlers, t)}
                label={t("files.calm.moreActions", { name: folder.name })}
              />
            </RowActions>
          </DataRow>
        );
      })}

      {files.map((file) => {
        const isSelected = selection.selectedFiles.has(file.id);
        const item = { id: file.id, type: "file" as const, name: file.name };
        const size = formatFileSize(Number(file.size));
        const isBlocked = isScanBlocked(file);

        return (
          <DataRow
            key={file.id}
            selected={isSelected}
            active={openFileId === file.id}
            onOpen={onPreview && !isBlocked ? () => onPreview(file) : undefined}
            openLabel={file.name}
            className={cn(draggedIds.has(file.id) && "opacity-50")}
            draggable={canDrag}
            onDragStart={canDrag ? (e) => dnd.handleDragStart(e, item) : undefined}
            onDragEnd={canDrag ? dnd.handleDragEnd : undefined}
          >
            <span role="cell">
              <Checkbox
                checked={isSelected}
                onCheckedChange={(checked) => selection.toggleFile(file.id, checked === true)}
                aria-label={t("filesTable.selectFile", { fileName: file.name })}
              />
            </span>
            <NameBlock
              icon={<FileTypeIcon name={file.name} />}
              title={file.name}
              tag={file.source === "capio" && <CapioTag />}
              sub={file.description}
              phoneSub={phoneLine(size, added(file.createdAt), inShares(file.id))}
              extra={<ScanLine file={file} />}
            />
            <span role="cell" className="row-cell truncate text-[13px] tabular-nums text-ink-2 max-sm:hidden">
              {size}
            </span>
            <span
              role="cell"
              className={cn("row-cell truncate text-[13px] text-ink-3", isCompact ? "hidden" : "max-lg:hidden")}
            >
              {added(file.createdAt)}
            </span>
            <SharedCell shares={sharesByItem?.get(file.id)} keepAfterLink={file.keepAfterLink} />
            <RowActions
              reveal={
                !isBlocked && (
                  <span className="flex gap-0.5 max-sm:hidden">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("files.calm.downloadItem", { name: file.name })}
                      onClick={() => onDownload(file.objectName, file.name)}
                    >
                      <IconDownload />
                    </Button>
                    {onShare && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("files.calm.shareItem", { name: file.name })}
                        onClick={() => onShare(file)}
                      >
                        <IconShare />
                      </Button>
                    )}
                  </span>
                )
              }
            >
              <ItemMenu
                entries={fileMenuEntries(file, fileHandlers, t)}
                label={t("files.calm.moreActions", { name: file.name })}
              />
            </RowActions>
          </DataRow>
        );
      })}
    </DataTable>
  );
}
