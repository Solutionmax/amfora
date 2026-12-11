import { IconArrowsMove, IconDownload, IconShare, IconTrash } from "@tabler/icons-react";
import type { useTranslations } from "next-intl";

import type { SelectionAction } from "@/components/calm/selection-row";

type Translate = ReturnType<typeof useTranslations>;

/** Share, Download as zip, Move, Delete: the actions on ticked files and folders. A missing handler leaves its action out. */
export function fileSelectionActions(
  t: Translate,
  handlers: { onShare?: () => void; onDownload?: () => void; onMove?: () => void; onDelete?: () => void }
): SelectionAction[] {
  const actions: (SelectionAction | null)[] = [
    handlers.onShare ? { key: "share", icon: IconShare, label: t("common.share"), onClick: handlers.onShare } : null,
    handlers.onDownload
      ? { key: "zip", icon: IconDownload, label: t("files.calm.downloadZip"), onClick: handlers.onDownload }
      : null,
    handlers.onMove ? { key: "move", icon: IconArrowsMove, label: t("common.move"), onClick: handlers.onMove } : null,
    handlers.onDelete
      ? { key: "delete", icon: IconTrash, label: t("common.delete"), onClick: handlers.onDelete }
      : null,
  ];
  return actions.filter((action): action is SelectionAction => action !== null);
}

/** Bytes of what is ticked: files by their size, folders by the total the server gives. */
export function selectedBytes(
  files: readonly { size: number | string }[],
  folders: readonly { totalSize?: string | number | null }[]
): number {
  return (
    files.reduce((sum, file) => sum + Number(file.size || 0), 0) +
    folders.reduce((sum, folder) => sum + Number(folder.totalSize || 0), 0)
  );
}
