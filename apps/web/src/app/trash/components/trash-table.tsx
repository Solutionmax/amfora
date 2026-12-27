"use client";

import { IconArrowBackUp, IconTrash } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { Cell, DataRow, DataTable, DataTableHead, HeadCell, NameCell, RowActions } from "@/components/calm/data-table";
import { SelectionRow } from "@/components/calm/selection-row";
import { FileTypeIcon, FolderIcon } from "@/components/files/file-type-icon";
import { ItemMenu } from "@/components/files/item-menu";
import { useAddedLabel } from "@/components/files/use-added-label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { TrashItem } from "@/http/endpoints/trash";
import { cn } from "@/lib/utils";
import { formatFileSize } from "@/utils/format-file-size";

/** Days left at which the number turns to the warning colour. */
const FEW_DAYS_LEFT = 3;

/**
 * Every row is its own grid, so the tracks are fixed. Phone: name and menu. Beside the summary there is
 * less room than the window says, so from there on the width of the table itself decides.
 */
const COLUMNS =
  "[--trash-cols:minmax(0,1fr)_36px] sm:[--trash-cols:20px_minmax(0,1fr)_36px] sm:@min-[460px]:[--trash-cols:20px_minmax(0,1fr)_76px_72px_36px] sm:@min-[680px]:[--trash-cols:20px_minmax(0,1fr)_128px_80px_72px_132px]";

export const trashKey = (item: TrashItem) => `${item.kind}:${item.id}`;

export function TrashTable({
  items,
  selected,
  onToggle,
  onSelectAll,
  onClear,
  onRestore,
  onDelete,
}: {
  items: TrashItem[];
  selected: ReadonlySet<string>;
  onToggle: (item: TrashItem, checked: boolean) => void;
  onSelectAll: (checked: boolean) => void;
  onClear: () => void;
  onRestore: (items: TrashItem[]) => void;
  onDelete: (items: TrashItem[]) => void;
}) {
  const t = useTranslations();
  const deletedLabel = useAddedLabel();
  const chosen = items.filter((item) => selected.has(trashKey(item)));
  const daysLeft = (item: TrashItem) => t("trash.daysLeft", { count: item.daysLeft });
  const wasIn = (item: TrashItem) => item.place ?? t("files.pageTitle");

  return (
    <div className="@container">
      <DataTable columns="var(--trash-cols)" label={t("trash.tableLabel")} className={COLUMNS}>
        {chosen.length > 0 ? (
          <SelectionRow
            count={chosen.length}
            total={items.length}
            meta={formatFileSize(chosen.reduce((sum, item) => sum + item.size, 0))}
            onToggleAll={onSelectAll}
            onClear={onClear}
            actions={[
              { key: "restore", icon: IconArrowBackUp, label: t("trash.restore"), onClick: () => onRestore(chosen) },
              { key: "purge", icon: IconTrash, label: t("trash.deleteForGood"), onClick: () => onDelete(chosen) },
            ]}
          />
        ) : (
          <DataTableHead className="max-sm:hidden">
            <HeadCell sr>
              <Checkbox
                checked={false}
                onCheckedChange={(checked) => onSelectAll(checked === true)}
                aria-label={t("trash.selectAll")}
              />
            </HeadCell>
            <HeadCell>{t("trash.columns.name")}</HeadCell>
            <HeadCell className="@max-[680px]:hidden">{t("trash.columns.deleted")}</HeadCell>
            <HeadCell className="@max-[460px]:hidden">{t("trash.columns.timeLeft")}</HeadCell>
            <HeadCell className="@max-[460px]:hidden">{t("trash.columns.size")}</HeadCell>
            <HeadCell sr>{t("trash.columns.actions")}</HeadCell>
          </DataTableHead>
        )}

        {items.map((item) => {
          const isSelected = selected.has(trashKey(item));
          const size = formatFileSize(item.size);
          const isFolder = item.kind === "folder";
          const sub = isFolder
            ? `${t("trash.folderMeta", { count: item.fileCount })} · ${t("trash.wasInShort", { place: wasIn(item) })}`
            : t("trash.wasIn", { place: wasIn(item) });
          const isSoon = item.daysLeft <= FEW_DAYS_LEFT;

          return (
            <DataRow key={trashKey(item)} selected={isSelected}>
              <span role="cell" className="max-sm:hidden">
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={(checked) => onToggle(item, checked === true)}
                  aria-label={t("trash.selectItem", { name: item.name })}
                />
              </span>
              <NameCell
                icon={isFolder ? <FolderIcon /> : <FileTypeIcon name={item.name} />}
                title={item.name}
                sub={
                  <>
                    <span className="max-sm:hidden @max-[460px]:hidden">{sub}</span>
                    <span className={cn("sm:@min-[460px]:hidden", isSoon && "text-warn")}>
                      {size} · {daysLeft(item)}
                    </span>
                  </>
                }
              />
              <Cell quiet className="max-sm:hidden @max-[680px]:hidden">
                {deletedLabel(item.deletedAt)}
              </Cell>
              <Cell className={cn("max-sm:hidden @max-[460px]:hidden", isSoon && "font-semibold text-warn")}>
                {daysLeft(item)}
              </Cell>
              <Cell className="max-sm:hidden @max-[460px]:hidden">{size}</Cell>
              <RowActions
                reveal={
                  <Button
                    variant="outline"
                    size="sm"
                    className="max-sm:hidden @max-[680px]:hidden"
                    onClick={() => onRestore([item])}
                  >
                    <IconArrowBackUp />
                    {t("trash.restore")}
                  </Button>
                }
              >
                <ItemMenu
                  label={t("trash.moreActions", { name: item.name })}
                  entries={[
                    {
                      key: "restore",
                      label: t("trash.restore"),
                      icon: IconArrowBackUp,
                      onSelect: () => onRestore([item]),
                    },
                    {
                      key: "purge",
                      label: t("trash.deleteForGood"),
                      icon: IconTrash,
                      onSelect: () => onDelete([item]),
                      destructive: true,
                    },
                  ]}
                />
              </RowActions>
            </DataRow>
          );
        })}
      </DataTable>
    </div>
  );
}
