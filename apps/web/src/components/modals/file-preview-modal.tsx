"use client";

import { IconDownload } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { EmbedLinks } from "@/components/files/embed-links";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFilePreview } from "@/hooks/use-file-preview";
import { getFileType } from "@/utils/file-types";
import { FilePreviewRenderer } from "./previews";

interface FilePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  file: {
    name: string;
    objectName: string;
    type?: string;
    id?: string;
    description?: string;
  };
  isReverseShare?: boolean;
  /** The one who looks owns the file, and can put it in a share. */
  isOwner?: boolean;
  sharePassword?: string;
}

export function FilePreviewModal({
  isOpen,
  onClose,
  file,
  isReverseShare = false,
  isOwner = false,
  sharePassword,
}: FilePreviewModalProps) {
  const t = useTranslations();
  const previewState = useFilePreview({ file, isOpen, isReverseShare, sharePassword });
  const fileType = getFileType(file.name);
  const isImage = fileType === "image";
  const isMedia = isImage || fileType === "video" || fileType === "audio";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="truncate" title={file.name}>
            {file.name}
          </DialogTitle>
          <DialogDescription className={file.description ? "line-clamp-2" : "sr-only"}>
            {file.description || t("filePreview.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-6 min-h-0 flex-1 overflow-auto px-6">
          <FilePreviewRenderer
            fileType={previewState.fileType}
            fileName={file.name}
            previewUrl={previewState.previewUrl}
            videoBlob={previewState.videoBlob}
            textContent={previewState.textContent}
            isLoading={previewState.isLoading}
            pdfAsBlob={previewState.pdfAsBlob}
            pdfLoadFailed={previewState.pdfLoadFailed}
            onPdfLoadError={previewState.handlePdfLoadError}
            description={file.description}
            onDownload={previewState.handleDownload}
          />
          {isOpen && !isReverseShare && isMedia && !previewState.isLoading && file.id && (
            <EmbedLinks
              fileId={file.id}
              fileName={file.name}
              imageUrl={isImage ? (previewState.previewUrl ?? undefined) : undefined}
              isOwner={isOwner}
            />
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t("common.close")}
          </Button>
          <Button onClick={previewState.handleDownload}>
            <IconDownload />
            {t("common.download")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
