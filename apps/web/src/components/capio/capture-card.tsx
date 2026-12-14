"use client";

import { useState } from "react";
import { IconLink, IconPlayerPlayFilled } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { FileTypeIcon } from "@/components/files/file-type-icon";
import { Button } from "@/components/ui/button";
import type { Capture } from "@/http/endpoints/capio";
import { captureKind, captureUrl, formatDuration, linkState } from "@/lib/capio";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/utils";
import { formatFileSize } from "@/utils/format-file-size";
import { LifetimeRing } from "./lifetime-ring";
import { useLinkLabel } from "./use-link-label";

/** The name without its extension, as Capio names it: "Screenshot 21.14". */
export function captureTitle(capture: Pick<Capture, "name" | "extension">): string {
  const ending = `.${capture.extension}`.toLowerCase();
  return capture.name.toLowerCase().endsWith(ending) ? capture.name.slice(0, -ending.length) : capture.name;
}

interface Picture {
  width: number;
  height: number;
  /** Seconds, for a recording. */
  duration?: number;
}

/** The picture of a capture: the image itself, or the first frame of a recording. */
function Thumbnail({ capture, url, onPicture }: { capture: Capture; url?: string; onPicture: (p: Picture) => void }) {
  const kind = captureKind(capture.extension);
  if (!url)
    return (
      <span className="grid size-full place-items-center text-ink-icon">
        <FileTypeIcon name={capture.name} size={26} />
      </span>
    );
  if (kind === "recording")
    return (
      <video
        src={`${url}#t=0.1`}
        preload="metadata"
        muted
        playsInline
        aria-hidden="true"
        className="size-full object-cover"
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          onPicture({ width: video.videoWidth, height: video.videoHeight, duration: video.duration });
        }}
      />
    );
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      draggable={false}
      className="size-full object-cover"
      onLoad={(event) =>
        onPicture({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
      }
    />
  );
}

/**
 * One capture as a card: its picture (16:10), name, size in pixels and bytes, and how long its
 * link stays open, with a button that copies the link Capio handed out.
 */
export function CaptureCard({ capture, url, now }: { capture: Capture; url?: string; now: Date }) {
  const t = useTranslations("capio");
  const linkLabel = useLinkLabel();
  const [picture, setPicture] = useState<Picture | null>(null);
  const kind = captureKind(capture.extension);
  const state = linkState(capture, now);
  const title = captureTitle(capture);
  const duration = picture?.duration ? formatDuration(picture.duration) : null;
  const pixels = picture && picture.width > 0 ? `${picture.width} × ${picture.height}` : null;
  const meta = [pixels, formatFileSize(Number(capture.size))].filter(Boolean).join(" · ");

  const copy = async () => {
    const link = captureUrl(window.location.origin, capture);
    if (!link) return;
    try {
      await copyText(link);
      toast.success(t("card.copied"));
    } catch (error) {
      console.error("Copy failed:", error);
      toast.error(t("card.copyFailed"));
    }
  };

  return (
    <figure className="m-0 min-w-0">
      <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-surface-2 shadow-[0_0_0_1px_var(--line),0_10px_20px_-14px_rgba(14,32,54,0.35)] dark:shadow-[0_0_0_1px_var(--line),0_10px_20px_-14px_rgba(0,0,0,0.8)]">
        <Thumbnail capture={capture} url={url} onPicture={setPicture} />
        {kind !== "screenshot" && (
          <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-[rgba(14,32,54,0.82)] px-2 py-[3px] font-mono text-[11px] font-medium text-white">
            {kind === "recording" ? (
              <>
                <IconPlayerPlayFilled className="size-[11px]" aria-label={t("card.recording")} />
                {duration}
              </>
            ) : (
              t("card.gif")
            )}
          </span>
        )}
      </div>
      <figcaption className="grid gap-0.5 pt-[9px]">
        <b className="truncate text-[13.5px] font-semibold" title={capture.name}>
          {title}
        </b>
        <small className="truncate font-mono text-[11.5px] font-medium text-ink-3 [font-variant-ligatures:none]">
          {meta}
        </small>
        <span className="mt-[3px] flex min-w-0 items-center gap-[7px] text-[12.5px] text-ink-3">
          <LifetimeRing fraction={state.state === "open" ? state.fraction : 0} />
          <span className={cn("min-w-0 flex-1", state.state !== "open" && "text-ink-2")}>{linkLabel(state)}</span>
          {captureUrl("", capture) !== null && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void copy()}
              aria-label={t("card.copyLink", { name: title })}
              className="-my-1.5 -mr-2 size-8 shrink-0 text-ink-icon hover:text-ink"
            >
              <IconLink className="size-4" />
            </Button>
          )}
        </span>
      </figcaption>
    </figure>
  );
}
