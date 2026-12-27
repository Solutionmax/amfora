"use client";

import { useMemo, useState } from "react";
import { IconDotsVertical, IconDownload, IconEye, IconFolderShare, IconInbox, IconTrash } from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";

import { groupByDay } from "@/app/activity/lib/activity-events";
import { useEventText } from "@/components/activity/use-event-text";
import { ListRow } from "@/components/calm/list-row";
import { DayHeading } from "@/components/calm/section-heading";
import { isScanBlocked, ScanLine } from "@/components/files/scan-status";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { copyReverseShareFileToUserFiles, deleteReverseShareFile } from "@/http/endpoints/reverse-shares";
import type { ReverseShareFile } from "@/http/endpoints/reverse-shares/types";
import { formatFileSize } from "@/utils/format-file-size";
import { copyErrorMessage, downloadReceivedFile } from "../lib/received-file-actions";
import { ConfirmDialog } from "./confirm-dialog";
import { FileKindIcon } from "./file-kind-icon";
import { ReverseShareFilePreviewModal } from "./reverse-share-file-preview-modal";

interface ReceivedFilesSectionProps {
  files: ReverseShareFile[];
  onFileDeleted?: () => void;
}

/** What came in through a receive link, newest first, per day. */
export function ReceivedFilesSection({ files, onFileDeleted }: ReceivedFilesSectionProps) {
  const t = useTranslations();
  const format = useFormatter();
  const text = useEventText();
  const days = useMemo(
    () =>
      groupByDay(
        [...files].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        new Date()
      ),
    [files]
  );
  const [previewFile, setPreviewFile] = useState<ReverseShareFile | null>(null);
  const [fileToDelete, setFileToDelete] = useState<ReverseShareFile | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDownload = async (file: ReverseShareFile) => {
    try {
      await downloadReceivedFile(file);
    } catch (error) {
      console.error("Download error:", error);
      toast.error(t("reverseShares.modals.details.downloadError"));
    }
  };

  const handleCopy = (file: ReverseShareFile) => {
    toast.promise(copyReverseShareFileToUserFiles(file.id), {
      loading: t("reverseShares.components.fileActions.copying"),
      success: t("reverseShares.modals.receivedFiles.copySuccess"),
      error: (error: unknown) => copyErrorMessage(error, t),
    });
  };

  const confirmDelete = async () => {
    if (!fileToDelete) return;
    setIsDeleting(true);
    try {
      await deleteReverseShareFile(fileToDelete.id);
      toast.success(t("reverseShares.modals.receivedFiles.deleteSuccess"));
      setFileToDelete(null);
      onFileDeleted?.();
    } catch (error) {
      console.error("Error deleting file:", error);
      toast.error(t("reverseShares.modals.receivedFiles.deleteError"));
    } finally {
      setIsDeleting(false);
    }
  };

  if (!files.length) {
    return (
      <div className="flex flex-col items-center gap-2.5 py-10 text-center text-[13px] text-ink-3">
        <IconInbox className="size-[26px] text-ink-icon" stroke={1.6} aria-hidden="true" />
        <p>{t("reverseShares.calm.nothingYet")}</p>
      </div>
    );
  }

  return (
    <>
      {days.map((day) => (
        <section key={day.key} aria-labelledby={`came-in-${day.key}`}>
          <DayHeading>
            <span id={`came-in-${day.key}`}>
              {day.label === "date"
                ? format.dateTime(day.date, { weekday: "long", day: "numeric", month: "short" })
                : text.day(day.date)}
            </span>
          </DayHeading>
          <div>
            {day.events.map((file) => {
              const size = formatFileSize(Number(file.size || 0));
              const time = format.dateTime(new Date(file.createdAt), { hour: "numeric", minute: "2-digit" });
              const sender = [file.uploaderName, file.uploaderEmail].filter(Boolean).join(" · ");
              const isBlocked = isScanBlocked(file);
              return (
                <ListRow
                  key={file.id}
                  icon={<FileKindIcon name={file.name} />}
                  title={<span title={file.name}>{file.name}</span>}
                  sub={
                    <>
                      <span className="sm:hidden">{size} · </span>
                      {sender || t("reverseShares.components.fileRow.anonymous")} · {time}
                      {file.description && (
                        <span
                          className="block text-ink-2 max-sm:truncate sm:line-clamp-2 sm:whitespace-normal"
                          title={file.description}
                        >
                          {file.description}
                        </span>
                      )}
                      <ScanLine file={file} />
                    </>
                  }
                  end={
                    <>
                      {!isBlocked && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100 max-lg:hidden"
                          onClick={() => handleCopy(file)}
                        >
                          <IconFolderShare />
                          {t("reverseShares.calm.copyToMyFiles")}
                        </Button>
                      )}
                      <span className="hidden text-[13px] tabular-nums text-ink-2 sm:inline">{size}</span>
                      {!isBlocked && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="max-sm:hidden"
                          onClick={() => handleDownload(file)}
                          aria-label={t("reverseShares.components.fileActions.download")}
                        >
                          <IconDownload />
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t("reverseShares.calm.moreActionsFor", { name: file.name })}
                          >
                            <IconDotsVertical />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-[210px]">
                          {!isBlocked && (
                            <>
                              <DropdownMenuItem onClick={() => setPreviewFile(file)}>
                                <IconEye />
                                {t("reverseShares.components.fileActions.preview")}
                              </DropdownMenuItem>
                              <DropdownMenuItem className="sm:hidden" onClick={() => handleDownload(file)}>
                                <IconDownload />
                                {t("reverseShares.components.fileActions.download")}
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleCopy(file)}>
                                <IconFolderShare />
                                {t("reverseShares.calm.copyToMyFiles")}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                            </>
                          )}
                          <DropdownMenuItem variant="destructive" onClick={() => setFileToDelete(file)}>
                            <IconTrash />
                            {t("reverseShares.components.fileActions.delete")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  }
                />
              );
            })}
          </div>
        </section>
      ))}
      <ConfirmDialog
        open={!!fileToDelete}
        title={t("reverseShares.calm.deleteFileTitle", { name: fileToDelete?.name ?? "" })}
        description={t("reverseShares.calm.deleteFileText")}
        confirmLabel={t("reverseShares.components.fileActions.delete")}
        busyLabel={t("common.deleting")}
        busy={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setFileToDelete(null)}
      />

      {previewFile && (
        <ReverseShareFilePreviewModal isOpen={!!previewFile} onClose={() => setPreviewFile(null)} file={previewFile} />
      )}
    </>
  );
}
