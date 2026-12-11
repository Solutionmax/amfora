"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

import type { EmbedKind } from "@/http/endpoints/files/types";
import { formatDuration } from "@/lib/embed-info";
import { cn } from "@/lib/utils";

/** What only the browser can tell once the file has loaded. */
export interface MediaFacts {
  /** "1204 × 882" for a picture or a video. */
  dimensions?: string;
  /** "0:04" for a video or a recording. */
  duration?: string;
}

interface EmbedMediaProps {
  kind: EmbedKind;
  name: string;
  src: string;
  /** A picture at its own size instead of fitted to the screen. */
  isFullSize: boolean;
  onToggleFullSize: () => void;
  onFacts: (facts: MediaFacts) => void;
}

const dimensionsOf = (width: number, height: number) => (width > 0 && height > 0 ? `${width} × ${height}` : undefined);

const imageFacts = (image: HTMLImageElement): MediaFacts => ({
  dimensions: dimensionsOf(image.naturalWidth, image.naturalHeight),
});

const playerFacts = (player: HTMLMediaElement): MediaFacts => ({
  dimensions: player instanceof HTMLVideoElement ? dimensionsOf(player.videoWidth, player.videoHeight) : undefined,
  duration: formatDuration(player.duration) || undefined,
});

const FRAME = "bench-media share-rise block max-w-full max-md:mx-auto";
const FITTED = "max-h-[62dvh] md:max-h-[calc(100dvh-300px)]";
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35";

/** The file itself: a picture that opens to its full size, or the browser's own player. */
export function EmbedMedia({ kind, name, src, isFullSize, onToggleFullSize, onFacts }: EmbedMediaProps) {
  const t = useTranslations();
  const imageRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  // A file that came out of the cache can be there before the handlers below are attached.
  useEffect(() => {
    const image = imageRef.current;
    const player = videoRef.current ?? audioRef.current;
    if (image?.complete) onFacts(imageFacts(image));
    if (player && player.readyState >= HTMLMediaElement.HAVE_METADATA) onFacts(playerFacts(player));
  }, [onFacts]);

  if (kind === "video") {
    return (
      <video
        ref={videoRef}
        className={cn(FRAME, FITTED)}
        src={src}
        controls
        playsInline
        preload="metadata"
        onLoadedMetadata={(event) => onFacts(playerFacts(event.currentTarget))}
      />
    );
  }

  if (kind === "audio") {
    return (
      <audio
        ref={audioRef}
        className="share-rise block w-full max-w-[560px]"
        src={src}
        controls
        preload="metadata"
        onLoadedMetadata={(event) => onFacts(playerFacts(event.currentTarget))}
      />
    );
  }

  return (
    <img
      ref={imageRef}
      className={cn(FRAME, FOCUS, isFullSize ? "max-w-none cursor-zoom-out" : cn(FITTED, "cursor-zoom-in"))}
      src={src}
      alt={name}
      role="button"
      tabIndex={0}
      aria-label={`${name}. ${t("public.embed.fullSize")}`}
      aria-pressed={isFullSize}
      onLoad={(event) => onFacts(imageFacts(event.currentTarget))}
      onClick={onToggleFullSize}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onToggleFullSize();
      }}
    />
  );
}
