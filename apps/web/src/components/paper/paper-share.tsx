"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconCheck,
  IconDownload,
  IconEye,
  IconFolder,
  IconLoader2,
  IconLock,
  IconShieldCheck,
} from "@tabler/icons-react";
import { useLocale, useTranslations } from "next-intl";

import { canPreviewOnDownloadPage } from "@/components/brand/cover-pick";
import { Countdown } from "@/components/brand/stage-shell";
import { isScanBlocked, ScanLine, type ScanStatus } from "@/components/files/scan-status";
import { Fit } from "@/components/paper/fit";
import { lifeFraction } from "@/components/paper/life";
import { LifeRing } from "@/components/paper/life-ring";
import { From, PaperTable } from "@/components/paper/paper-shell";
import { SheetFace } from "@/components/paper/sheet-face";
import { extensionOf, MAX_SHEETS, SHEET_SIZE, sheetKind, tableFor } from "@/components/paper/sheet-kind";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getFileIcon } from "@/utils/file-icons";
import { formatFileSize } from "@/utils/format-file-size";

export interface PaperShareFile {
  id: string;
  name: string;
  size: number | string;
  objectName: string;
  scanStatus?: ScanStatus | null;
  scanDetail?: string | null;
}

export interface PaperShareFolder {
  id: string;
  name: string;
  totalSize?: string | null;
}

interface PaperShareProps {
  /** The installation, as the one who shares. */
  sender: string;
  title: string;
  message?: string | null;
  sharedAt?: string | null;
  expiration?: string | null;
  files: PaperShareFile[];
  folders: PaperShareFolder[];
  /** All files of the share, the ones in its folders included. */
  fileCount: number;
  totalBytes: number;
  hasPassword?: boolean;
  footnote?: string;
  onDownload: (objectName: string, fileName: string) => Promise<void>;
  onDownloadFolder: (folderId: string, folderName: string) => Promise<void>;
  onBulkDownload?: () => Promise<void>;
  onPreview?: (file: PaperShareFile) => void;
  /** The address of a picture, to show it on its sheet. Left out where nothing may be fetched. */
  pictureUrl?: (file: PaperShareFile) => Promise<string>;
  children?: React.ReactNode;
}

type Thing =
  | { key: string; file: PaperShareFile; folder?: undefined }
  | { key: string; folder: PaperShareFolder; file?: undefined };

/** Sheets leave the table for the button this far apart. */
const TAKE_EVERY_MS = 420;
const TAKE_MS = 750;
/** How long the button says it is done before the sheets are dealt again. */
const DONE_MS = 2400;
const DEAL_STEP_S = 0.12;
/** Screen height the table leaves to the bar above and the index below. */
const TABLE_RESERVE = 300;
const TABLE_MAX_SCALE = 1.12;
const TABLE_EDGE = 6;
/** Room under a sheet for its name. */
const CAPTION_ROOM = 34;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A share, opened. The files lie on the table as sheets, dealt out one by one; Download all
 * takes them back one by one. Under the table every file has its own line.
 */
export function PaperShare({
  sender,
  title,
  message,
  sharedAt,
  expiration,
  files,
  folders,
  totalBytes,
  hasPassword,
  footnote,
  onDownload,
  onDownloadFolder,
  onBulkDownload,
  onPreview,
  pictureUrl,
  children,
}: PaperShareProps) {
  const t = useTranslations();
  const locale = useLocale();
  const [phase, setPhase] = useState<"idle" | "busy" | "done">("idle");
  const [taken, setTaken] = useState<Record<string, string>>({});
  const [fetched, setFetched] = useState<Set<string>>(() => new Set());
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const [deal, setDeal] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const sheets = useRef(new Map<string, HTMLElement>());

  const things: Thing[] = useMemo(
    () => [
      ...files.map((file) => ({ key: file.id, file })),
      ...folders.map((folder) => ({ key: `folder:${folder.id}`, folder })),
    ],
    [files, folders]
  );
  const hidden = Math.max(0, things.length - MAX_SHEETS);
  const shown = hidden ? things.slice(0, MAX_SHEETS - 1) : things;
  const table = tableFor(things.length);
  const single = things.length === 1 && files.length === 1;
  const isEmpty = things.length === 0;
  // A file the virus scan holds back is listed with its status and cannot be opened by anybody.
  const hasOnlyBlocked = folders.length === 0 && files.length > 0 && files.every(isScanBlocked);
  const allClean = files.length > 0 && files.every((file) => file.scanStatus === "clean");

  useEffect(() => {
    if (!pictureUrl) return;
    let cancelled = false;
    for (const thing of shown) {
      const file = thing.file;
      if (!file || sheetKind(file.name) !== "photo" || isScanBlocked(file)) continue;
      pictureUrl(file)
        .then((url) => !cancelled && setPictures((current) => ({ ...current, [file.id]: url })))
        // Without its picture the sheet keeps the drawn stand-in.
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
    // The files of a share do not change while its page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files.length, pictureUrl]);

  const markFetched = (keys: string[]) => setFetched((current) => new Set([...current, ...keys]));

  const downloadOne = async (thing: Thing) => {
    if (phase === "busy") return;
    if (thing.folder) await onDownloadFolder(thing.folder.id, thing.folder.name);
    else await onDownload(thing.file.objectName, thing.file.name);
    markFetched([thing.key]);
  };

  /** Moves one sheet onto the button. The table is scaled, so the distance is measured on screen. */
  const take = (key: string) => {
    const sheet = sheets.current.get(key);
    const target = button.current;
    if (!sheet || !target) return;
    const from = sheet.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const scale = from.width / sheet.offsetWidth || 1;
    const x = (to.left + to.width / 2 - from.left - from.width / 2) / scale;
    const y = (to.top + to.height / 2 - from.top - from.height / 2) / scale;
    setTaken((current) => ({ ...current, [key]: `${x}px ${y}px` }));
    markFetched([key]);
  };

  const downloadAll = async () => {
    if (phase !== "idle") return;
    setPhase("busy");
    const keys = [...shown.map((thing) => thing.key), ...(hidden ? ["more"] : [])];
    keys.forEach((key, index) => setTimeout(() => take(key), index * TAKE_EVERY_MS));
    const download = single
      ? onDownload(files[0].objectName, files[0].name)
      : (onBulkDownload?.() ?? Promise.resolve());
    await Promise.all([download, wait(keys.length * TAKE_EVERY_MS + TAKE_MS)]);
    markFetched(things.map((thing) => thing.key));
    setPhase("done");
    await wait(DONE_MS);
    setTaken({});
    setDeal((current) => current + 1);
    setPhase("idle");
  };

  const sharedOn = sharedAt ? new Date(sharedAt) : null;
  const dayMonth = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  const until = expiration ? new Date(expiration) : null;
  const sizeOf = (thing: Thing) =>
    formatFileSize(Number((thing.folder ? thing.folder.totalSize : thing.file.size) || 0));

  return (
    <PaperTable footnote={footnote}>
      <main className="pp-main">
        <section className="pp-txt">
          <From
            sender={{
              name: sender,
              action: t("public.stage.shared"),
              line: sharedOn && !Number.isNaN(sharedOn.getTime()) ? dayMonth.format(sharedOn) : undefined,
            }}
          />
          <h1 className={cn(title.length > 60 && "long")}>{title}</h1>
          {message && <p>{message}</p>}
          <div className="pp-act">
            <Button
              ref={button}
              type="button"
              className={cn("pp-btn", phase !== "idle" && phase)}
              onClick={() => void downloadAll()}
              disabled={phase !== "idle" || isEmpty || hasOnlyBlocked}
              data-testid="paper-download-all"
            >
              {phase === "busy" ? (
                <IconLoader2 className="size-[18px] animate-spin" />
              ) : phase === "done" ? (
                <IconCheck className="size-[18px]" />
              ) : (
                <IconDownload className="size-[18px]" />
              )}
              <span aria-live="polite">
                {phase === "busy"
                  ? t("paper.share.downloading")
                  : phase === "done"
                    ? t("paper.share.downloaded")
                    : single
                      ? t("share.download")
                      : t("share.downloadAll")}
              </span>
              <span className="mono">{formatFileSize(totalBytes)}</span>
            </Button>
            {until && !Number.isNaN(until.getTime()) && (
              <span>{t("public.receive.limits.until", { date: dayMonth.format(until) })}</span>
            )}
          </div>
          <div className="pp-facts">
            {allClean && (
              <span>
                <IconShieldCheck aria-hidden="true" />
                {t("paper.share.scanned")}
              </span>
            )}
            <span>
              <IconLock aria-hidden="true" />
              {hasPassword ? t("public.download.passwordVerified") : t("public.stage.linkOnly")} ·{" "}
              {t("public.stage.noAccount")}
            </span>
            {expiration && (
              <span>
                <LifeRing fraction={lifeFraction(sharedAt ?? expiration, expiration)} />
                <span className="tabular-nums">
                  {t("public.stage.availableFor")} <Countdown until={expiration} />
                </span>
              </span>
            )}
          </div>
        </section>

        {!isEmpty && (
          <Fit
            key={deal}
            width={table.width}
            height={table.height}
            max={TABLE_MAX_SCALE}
            reserve={TABLE_RESERVE}
            className="pp-stage"
          >
            {shown.map((thing, index) => {
              const slot = table.slots[index];
              const kind = thing.folder ? "folder" : sheetKind(thing.file.name);
              const size = SHEET_SIZE[kind];
              const isBlocked = !!thing.file && isScanBlocked(thing.file);
              const canPreview = !!thing.file && !!onPreview && !isBlocked && canPreviewOnDownloadPage(thing.file.name);
              const name = thing.folder ? thing.folder.name : thing.file.name;
              const act = () => (canPreview ? onPreview?.(thing.file!) : void downloadOne(thing));
              return (
                <figure
                  key={thing.key}
                  ref={(element) => {
                    if (element) sheets.current.set(thing.key, element);
                    else sheets.current.delete(thing.key);
                  }}
                  className={cn("pp-sh", index === 0 && "up", taken[thing.key] && "gone")}
                  style={{
                    left: slot.x - size.w / 2,
                    // A tall sheet in a high place would stick out above the table.
                    top: Math.max(TABLE_EDGE, Math.min(slot.y - size.h / 2, table.height - size.h - CAPTION_ROOM)),
                    width: size.w,
                    zIndex: slot.z,
                    translate: taken[thing.key],
                    ["--r" as string]: `${slot.r}deg`,
                    ["--d" as string]: `${index * DEAL_STEP_S}s`,
                  }}
                >
                  {thing.folder ? (
                    <button
                      type="button"
                      className="pp-fold"
                      style={{ height: size.h }}
                      onClick={act}
                      aria-label={`${t("common.download")}: ${name}`}
                    >
                      <span className="bk" />
                      <span className="p" />
                      <span className="p" />
                      <span className="fr">
                        <b>{name}</b>
                        <em>
                          {t("public.download.folder")} · {sizeOf(thing)}
                        </em>
                      </span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="pp-paper"
                        style={{ height: size.h }}
                        onClick={act}
                        disabled={isBlocked}
                        aria-label={`${canPreview ? t("public.download.preview") : t("common.download")}: ${name}`}
                      >
                        <SheetFace
                          kind={sheetKind(name)}
                          name={name}
                          line={`${extensionOf(name).toUpperCase() || t("public.kind.other")} · ${sizeOf(thing)}`}
                          owner={sender}
                          picture={pictures[thing.file.id]}
                        />
                      </button>
                      <figcaption>
                        <span>{name}</span>
                        <em>{sizeOf(thing)}</em>
                      </figcaption>
                      {!isBlocked && (
                        <span className="pp-pill">
                          {canPreview && (
                            <button type="button" onClick={() => onPreview?.(thing.file!)}>
                              <IconEye aria-hidden="true" />
                              {t("public.download.preview")}
                            </button>
                          )}
                          <button type="button" onClick={() => void downloadOne(thing)}>
                            <IconDownload aria-hidden="true" />
                            {canPreview ? sizeOf(thing) : t("common.download")}
                          </button>
                        </span>
                      )}
                    </>
                  )}
                </figure>
              );
            })}
            {hidden > 0 && (
              <figure
                ref={(element) => {
                  if (element) sheets.current.set("more", element);
                  else sheets.current.delete("more");
                }}
                className={cn("pp-sh", taken.more && "gone")}
                style={{
                  left: table.slots[MAX_SHEETS - 1].x - SHEET_SIZE.more.w / 2,
                  top: table.slots[MAX_SHEETS - 1].y - SHEET_SIZE.more.h / 2,
                  width: SHEET_SIZE.more.w,
                  zIndex: table.slots[MAX_SHEETS - 1].z,
                  translate: taken.more,
                  ["--r" as string]: `${table.slots[MAX_SHEETS - 1].r}deg`,
                  ["--d" as string]: `${(MAX_SHEETS - 1) * DEAL_STEP_S}s`,
                }}
              >
                <span className="pp-paper pp-more" style={{ height: SHEET_SIZE.more.h }}>
                  <b>+{hidden + 1}</b>
                  <span>{t("paper.share.more")}</span>
                </span>
              </figure>
            )}
          </Fit>
        )}

        {/* One file needs no list: its sheet and the button say it all. */}
        {things.length > 1 && (
          <div
            className={cn("pp-idx", things.length > MAX_SHEETS && "many")}
            style={{ ["--n" as string]: Math.min(MAX_SHEETS, things.length) }}
          >
            {things.map((thing) => {
              const name = thing.folder ? thing.folder.name : thing.file.name;
              const FileIcon = thing.folder ? IconFolder : getFileIcon(name).icon;
              const isBlocked = !!thing.file && isScanBlocked(thing.file);
              return (
                <button
                  key={thing.key}
                  type="button"
                  onClick={() => void downloadOne(thing)}
                  disabled={isBlocked || phase === "busy"}
                  title={name}
                >
                  <FileIcon stroke={1.75} aria-hidden="true" />
                  <b>{name}</b>
                  {isBlocked ? (
                    <span />
                  ) : fetched.has(thing.key) ? (
                    <IconCheck className="ok" stroke={2.4} aria-hidden="true" />
                  ) : (
                    <IconDownload stroke={1.75} aria-hidden="true" />
                  )}
                  <em>
                    {thing.folder ? `${t("public.download.folder")} · ` : ""}
                    {sizeOf(thing)}
                    {thing.file && <ScanLine file={thing.file} />}
                  </em>
                </button>
              );
            })}
          </div>
        )}
      </main>
      {children}
    </PaperTable>
  );
}
