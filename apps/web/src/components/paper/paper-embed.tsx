"use client";

import { useEffect, useRef, useState } from "react";
import { IconCheck, IconDownload, IconLink, IconLock, IconZoomIn } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Countdown } from "@/components/brand/stage-shell";
import { lifeFraction } from "@/components/paper/life";
import { LifeRing } from "@/components/paper/life-ring";
import { PaperTable } from "@/components/paper/paper-shell";
import { Button } from "@/components/ui/button";
import { useAppInfo } from "@/contexts/app-info-context";
import type { EmbedInfo } from "@/http/endpoints/files/types";
import { copyText } from "@/lib/clipboard";
import { formatDuration } from "@/lib/embed-info";
import { cn } from "@/lib/utils";
import { getFileIcon } from "@/utils/file-icons";
import { formatFileSize } from "@/utils/format-file-size";

const COPIED_MS = 1600;

interface MediaFacts {
  dimensions?: string;
  duration?: string;
}

const dimensionsOf = (width: number, height: number) => (width > 0 && height > 0 ? `${width} × ${height}` : undefined);

/**
 * One shared picture, video or recording in the paper theme: a print laid on the table, one bar
 * with its name, how long the link still lives and the two things to do with it.
 */
export function PaperEmbed({ id, info }: { id: string; info: EmbedInfo }) {
  const t = useTranslations();
  const { appName } = useAppInfo();
  const [facts, setFacts] = useState<MediaFacts>({});
  const [isZoomed, setIsZoomed] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const image = useRef<HTMLImageElement>(null);

  const { name, size, kind } = info;
  const rawUrl = `/e/${id}?raw=1`;
  const FileIcon = getFileIcon(name).icon;
  const subline = [t(`public.kind.${kind}`), facts.dimensions, facts.duration, formatFileSize(size)]
    .filter(Boolean)
    .join(" · ");

  // The app puts its own name in the tab once it has loaded; this page is about one file.
  useEffect(() => {
    if (appName) document.title = `${name} · ${appName}`;
  }, [name, appName]);

  // A picture that came out of the cache can be there before its handler is attached.
  useEffect(() => {
    const picture = image.current;
    if (picture?.complete) setFacts({ dimensions: dimensionsOf(picture.naturalWidth, picture.naturalHeight) });
  }, []);

  useEffect(() => {
    if (!isCopied) return;
    const timer = window.setTimeout(() => setIsCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [isCopied]);

  useEffect(() => {
    if (!isZoomed) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setIsZoomed(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isZoomed]);

  const copyLink = async () => {
    try {
      await copyText(`${window.location.origin}/e/${id}`);
      setIsCopied(true);
    } catch {
      toast.error(t("common.unexpectedError"));
    }
  };

  const playerFacts = (player: HTMLMediaElement) =>
    setFacts({
      dimensions: player instanceof HTMLVideoElement ? dimensionsOf(player.videoWidth, player.videoHeight) : undefined,
      duration: formatDuration(player.duration) || undefined,
    });

  return (
    <PaperTable footnote={t("public.stage.sharedSecurely")}>
      <main className="pp-embed">
        <figure className={cn("pp-print", kind !== "image" && "flat")}>
          {kind === "image" && (
            <>
              <img
                ref={image}
                src={rawUrl}
                alt={name}
                role="button"
                tabIndex={0}
                aria-label={`${name}. ${t("public.embed.fullSize")}`}
                onLoad={(event) =>
                  setFacts({
                    dimensions: dimensionsOf(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight),
                  })
                }
                onClick={() => setIsZoomed(true)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  setIsZoomed(true);
                }}
              />
              {facts.dimensions && (
                <span className="pp-zoomhint max-md:hidden" aria-hidden="true">
                  <IconZoomIn />
                  {t("public.embed.fullSize")}
                </span>
              )}
            </>
          )}
          {kind === "video" && (
            <video
              src={rawUrl}
              controls
              playsInline
              preload="metadata"
              onLoadedMetadata={(event) => playerFacts(event.currentTarget)}
            />
          )}
          {kind === "audio" && (
            <audio
              src={rawUrl}
              controls
              preload="metadata"
              onLoadedMetadata={(event) => playerFacts(event.currentTarget)}
            />
          )}
        </figure>

        <div className="pp-cbar">
          <span className="pp-cico">
            <FileIcon className="size-5" strokeWidth={1.75} />
          </span>
          <div className="pp-cname">
            <h1 title={name}>{name}</h1>
            <em>{subline}</em>
          </div>
          {info.expiresAt && (
            <div className="pp-cleft">
              <LifeRing fraction={lifeFraction(info.sharedAt ?? info.expiresAt, info.expiresAt)} />
              <span>
                <em>{t("public.stage.availableFor")}</em>
                <b>
                  <Countdown until={info.expiresAt} />
                </b>
              </span>
            </div>
          )}
          <div className="pp-cacts">
            <Button type="button" variant="outline" className="pp-btn" onClick={() => void copyLink()}>
              {isCopied ? <IconCheck className="size-[18px]" /> : <IconLink className="size-[18px]" />}
              <span aria-live="polite">{isCopied ? t("common.copied") : t("shares.calm.copyLink")}</span>
            </Button>
            <Button asChild className="pp-btn">
              <a href={rawUrl} download={name}>
                <IconDownload className="size-[18px]" />
                {t("common.download")}
              </a>
            </Button>
          </div>
        </div>

        <p className="pp-cnote">
          <IconLock aria-hidden="true" />
          <span>{t("public.stage.linkOnly")}</span>·<span>{t("public.stage.noAccount")}</span>
        </p>
      </main>

      {isZoomed && (
        <div className="pp-zoom" role="dialog" aria-modal="true" aria-label={name} onClick={() => setIsZoomed(false)}>
          <img src={rawUrl} alt={name} />
        </div>
      )}
    </PaperTable>
  );
}
