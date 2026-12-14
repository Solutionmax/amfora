"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { IconCopy, IconDownload, IconMaximize, IconShare, IconX } from "@tabler/icons-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { toast } from "sonner";

import { Ledger } from "@/components/calm/ledger";
import { ListRow } from "@/components/calm/list-row";
import { TextButton } from "@/components/calm/section-heading";
import { SidePanel } from "@/components/calm/side-panel";
import { CAPIO_BAND, CapioMark } from "@/components/capio/capio-mark";
import { FileTypeIcon } from "@/components/files/file-type-icon";
import { useAddedLabel } from "@/components/files/use-added-label";
import { Button } from "@/components/ui/button";
import type { Share } from "@/http/endpoints/shares/types";
import { isSameDay } from "@/lib/capio";
import { copyText } from "@/lib/clipboard";
import { getCachedDownloadUrl } from "@/lib/download-url-cache";
import { cn } from "@/lib/utils";
import { getFileType } from "@/utils/file-types";
import { formatFileSize } from "@/utils/format-file-size";

export interface DetailFile {
  id: string;
  name: string;
  description?: string;
  size: number;
  objectName: string;
  downloads?: number;
  /** "capio" for a file that came from Capio. */
  source?: string | null;
  /** The name of the key it came with. */
  sourceLabel?: string | null;
  keepAfterLink?: boolean;
  createdAt: string;
}

export interface FileDetailActions {
  onClose: () => void;
  onFullScreen: () => void;
  onDownload: () => void;
  onShare: () => void;
  onEdit: () => void;
  onMove: () => void;
  onDelete: () => void;
  /** Keep a file from Capio after its link ends, or undo that. */
  onKeep: (keep: boolean) => void;
}

/** "From Capio · MacBook Pro · 21:14", with a step to the Capio page. */
function FromCapio({ file }: { file: DetailFile }) {
  const t = useTranslations("capio.files");
  const format = useFormatter();
  const now = useNow();
  const made = new Date(file.createdAt);
  const time = format.dateTime(made, { hour: "2-digit", minute: "2-digit" });
  const when = isSameDay(made, now) ? time : `${format.dateTime(made, { day: "numeric", month: "short" })}, ${time}`;

  return (
    <div className={cn("mb-3 flex items-center gap-[11px] rounded-[10px] px-3 py-2.5", CAPIO_BAND)}>
      <CapioMark className="size-[26px]" />
      <div className="min-w-0 flex-1">
        <b className="block text-[13.5px] font-semibold">{t("fromCapio")}</b>
        <small className="block truncate text-[12.5px] text-ink-3">
          {[file.sourceLabel, when].filter(Boolean).join(" · ")}
        </small>
      </div>
      <Link
        href="/capio"
        className="shrink-0 rounded-sm text-[13px] font-semibold text-primary outline-none hover:text-[color-mix(in_oklab,var(--primary)_75%,var(--ink))] focus-visible:ring-[3px] focus-visible:ring-primary/35"
      >
        {t("showInCapio")}
      </Link>
    </div>
  );
}

/** "Keep after the link ends", or once chosen "Kept in Amfora · undo". */
function KeepAction({ file, onKeep }: { file: DetailFile; onKeep: (keep: boolean) => void }) {
  const t = useTranslations("capio.files");
  if (!file.keepAfterLink)
    return (
      <TextButton onClick={() => onKeep(true)} className="text-ink hover:text-primary">
        {t("keep")}
      </TextButton>
    );
  return (
    <span className="text-[13px] font-semibold text-ink-2">
      {t("kept")} ·{" "}
      <TextButton onClick={() => onKeep(false)} aria-label={t("undoKeep")}>
        {t("undo")}
      </TextButton>
    </span>
  );
}

/** A picture shows itself; anything else shows its type, with full screen for the real preview. */
function Preview({ file, onFullScreen }: { file: DetailFile; onFullScreen: () => void }) {
  const t = useTranslations("files.calm");
  const isImage = getFileType(file.name) === "image";
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    setUrl(null);
    if (!isImage) return;
    let isCurrent = true;
    getCachedDownloadUrl(file.objectName)
      .then((value) => isCurrent && setUrl(value))
      .catch((error) => console.warn("Preview not available:", error));
    return () => {
      isCurrent = false;
    };
  }, [file.objectName, isImage]);

  return (
    <div className="relative grid aspect-[3/2] place-items-center overflow-hidden rounded-xl bg-surface-2">
      {url ? (
        <img src={url} alt={t("previewOf", { name: file.name })} className="size-full object-contain" />
      ) : (
        <span className="grid h-[72%] aspect-[3/4] place-items-center rounded-md bg-surface shadow-[0_1px_2px_rgba(14,32,54,0.08),0_0_0_1px_var(--line)]">
          <FileTypeIcon name={file.name} size={28} className="text-ink-icon" />
        </span>
      )}
      <Button
        variant="outline"
        size="icon"
        onClick={onFullScreen}
        aria-label={t("fullScreen")}
        className="absolute right-2.5 top-2.5 bg-surface"
      >
        <IconMaximize />
      </Button>
    </div>
  );
}

/** The shares this file is in, each with its link to copy. */
function InShares({ shares }: { shares: Share[] }) {
  const t = useTranslations();
  const format = useFormatter();
  if (shares.length === 0) return null;

  const copy = async (alias: string) => {
    try {
      await copyText(`${window.location.origin}/s/${alias}`);
      toast.success(t("shares.messages.linkCopied"));
    } catch (error) {
      console.error("Copy failed:", error);
      toast.error(t("common.unexpectedError"));
    }
  };

  return (
    <section className="mt-7">
      <h3 className="mb-1.5 text-[14px] font-semibold">{t("files.calm.inShares", { count: shares.length })}</h3>
      {shares.map((share) => {
        const name = share.name || t("shares.calm.untitled");
        const alias = share.alias?.alias;
        const views = t("files.calm.shareViews", { count: share.views });
        const ends = share.expiration
          ? t("files.calm.shareEnds", {
              date: format.dateTime(new Date(share.expiration), { day: "numeric", month: "short" }),
            })
          : null;
        return (
          <ListRow
            key={share.id}
            icon={<IconShare />}
            title={name}
            sub={[views, ends].filter(Boolean).join(" · ")}
            end={
              alias && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void copy(alias)}
                  aria-label={t("files.calm.copyLinkOf", { name })}
                >
                  <IconCopy />
                  {t("shares.calm.copyLink")}
                </Button>
              )
            }
          />
        );
      })}
    </section>
  );
}

function DetailBody({
  file,
  folderName,
  shares,
  actions,
}: {
  file: DetailFile;
  folderName: string;
  shares: Share[];
  actions: FileDetailActions;
}) {
  const t = useTranslations();
  const added = useAddedLabel();

  const isCapio = file.source === "capio";

  return (
    <>
      {isCapio && <FromCapio file={file} />}
      <Preview file={file} onFullScreen={actions.onFullScreen} />
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={actions.onDownload}>
          <IconDownload />
          {t("common.download")}
        </Button>
        <Button variant="outline" onClick={actions.onShare}>
          <IconShare />
          {t("common.share")}
        </Button>
      </div>
      <div className="mt-3.5 flex flex-wrap items-center gap-x-[18px] gap-y-1">
        {isCapio && <KeepAction file={file} onKeep={actions.onKeep} />}
        <TextButton onClick={actions.onEdit} className="text-ink hover:text-primary">
          {t("files.calm.editShort")}
        </TextButton>
        <TextButton onClick={actions.onMove} className="text-ink hover:text-primary">
          {t("files.calm.moveToFolder")}
        </TextButton>
        <TextButton muted onClick={actions.onDelete} className="ml-auto">
          {t("common.delete")}
        </TextButton>
      </div>
      {file.description && <p className="mt-5 text-[13.5px] text-ink-2">{file.description}</p>}
      <Ledger
        className="mt-4"
        rows={[
          { label: t("files.calm.columns.size"), value: formatFileSize(Number(file.size)) },
          { label: t("files.calm.columns.added"), value: added(file.createdAt) },
          { label: t("files.calm.columns.downloads"), value: file.downloads ?? 0 },
          { label: t("files.calm.folder"), value: folderName },
        ]}
      />
      <InShares shares={shares} />
    </>
  );
}

/** Next to the list on a large screen: the open file with its preview, actions and facts. */
export function FileDetailColumn(props: {
  file: DetailFile;
  folderName: string;
  shares: Share[];
  actions: FileDetailActions;
}) {
  const t = useTranslations();

  return (
    <aside aria-label={props.file.name} className="sticky top-6 min-w-0 self-start border-l border-line pl-9">
      <div className="mb-3.5 flex items-start gap-3">
        <h2
          className="min-w-0 flex-1 truncate font-display text-[19px] font-bold tracking-[-0.015em]"
          title={props.file.name}
        >
          {props.file.name}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={props.actions.onClose}
          aria-label={t("common.close")}
          className="-mr-2"
        >
          <IconX />
        </Button>
      </div>
      <DetailBody {...props} />
    </aside>
  );
}

/** On a smaller screen the open file takes the whole screen. */
export function FileDetailSheet({
  file,
  folderName,
  shares,
  actions,
  onClose,
}: {
  file: DetailFile | null;
  folderName: string;
  shares: Share[];
  actions: FileDetailActions | null;
  onClose: () => void;
}) {
  return (
    <SidePanel
      open={!!file && !!actions}
      onOpenChange={(open) => !open && onClose()}
      title={file?.name ?? ""}
      width={480}
    >
      {file && actions && <DetailBody file={file} folderName={folderName} shares={shares} actions={actions} />}
    </SidePanel>
  );
}
