"use client";

import { useEffect, useState } from "react";
import { IconCheck, IconDownload, IconLink, IconLock } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { PaperEmbed } from "@/components/paper/paper-embed";
import { Button } from "@/components/ui/button";
import { useAppInfo } from "@/contexts/app-info-context";
import type { EmbedInfo } from "@/http/endpoints/files/types";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/utils";
import { getFileIcon } from "@/utils/file-icons";
import { formatFileSize } from "@/utils/format-file-size";
import { EmbedBench } from "./embed-bench";
import { EmbedMedia, type MediaFacts } from "./embed-media";

const COPIED_MS = 1600;

/**
 * An embedded file opened as a page: the file as large as the screen allows, one bar with its
 * name and the two things to do with it, and a line saying who can see it.
 */
function BenchEmbedView({ id, info }: { id: string; info: EmbedInfo }) {
  const t = useTranslations();
  const { appName } = useAppInfo();
  const [facts, setFacts] = useState<MediaFacts>({});
  const [isFullSize, setIsFullSize] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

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

  useEffect(() => {
    if (!isCopied) return;
    const timer = window.setTimeout(() => setIsCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [isCopied]);

  const copyLink = async () => {
    try {
      await copyText(`${window.location.origin}/e/${id}`);
      setIsCopied(true);
    } catch {
      toast.error(t("common.unexpectedError"));
    }
  };

  return (
    <EmbedBench className="max-md:pb-[98px]">
      <main
        className={cn(
          "flex min-w-0 flex-col gap-4 max-md:items-stretch max-md:justify-start max-md:gap-[18px]",
          isFullSize ? "items-start justify-start" : "items-center justify-center"
        )}
      >
        <EmbedMedia
          kind={kind}
          name={name}
          src={rawUrl}
          isFullSize={isFullSize}
          onToggleFullSize={() => setIsFullSize((current) => !current)}
          onFacts={setFacts}
        />

        {/* The bar only rises on wide screens: an animated ancestor would become the anchor of the fixed buttons below. */}
        <div className="bench-frag flex w-full max-w-[840px] items-center gap-3.5 max-md:flex-wrap max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none md:py-3 md:pl-4 md:pr-3.5 md:[animation:share-rise_0.7s_cubic-bezier(0.16,1,0.3,1)_0.08s_both]">
          <span className={cn("tile", kind === "video" && "tile-v")}>
            <FileIcon className="size-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <h1
              className="truncate font-display text-[17px] font-semibold leading-tight tracking-[-0.01em]"
              title={name}
            >
              {name}
            </h1>
            <p className="truncate text-[13px] tabular-nums text-ink-3">{subline}</p>
          </div>
          <div className="flex gap-2.5 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-[2] max-md:grid max-md:grid-cols-[1fr_1.4fr] max-md:border-t max-md:border-line max-md:bg-surface max-md:px-[18px] max-md:pb-[max(18px,env(safe-area-inset-bottom))] max-md:pt-3">
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="max-md:h-[46px] max-md:text-[15px]"
              onClick={copyLink}
            >
              {isCopied ? <IconCheck className="size-[18px]" /> : <IconLink className="size-[18px]" />}
              <span aria-live="polite">{isCopied ? t("common.copied") : t("shares.calm.copyLink")}</span>
            </Button>
            <Button
              asChild
              size="lg"
              className="shadow-[0_10px_24px_-12px_color-mix(in_oklab,var(--primary)_70%,transparent)] max-md:h-[46px] max-md:text-[15px]"
            >
              <a href={rawUrl} download={name}>
                <IconDownload className="size-[18px]" />
                {t("common.download")}
              </a>
            </Button>
          </div>
        </div>

        <p className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-xs text-ink-3">
          <span className="inline-flex items-center gap-1">
            <IconLock className="size-3.5 text-primary" />
            {t("public.stage.linkOnly")}
          </span>
          <span>{t("public.stage.noAccount")}</span>
          {kind === "image" && <span className="max-md:hidden">{t("public.embed.fullSize")}</span>}
        </p>
      </main>
    </EmbedBench>
  );
}

/** The page around an embedded file, in the look of the installation's public pages. */
export function EmbedView({ id, info }: { id: string; info: EmbedInfo }) {
  const { appPublicTheme } = useAppInfo();
  return appPublicTheme === "paper" ? <PaperEmbed id={id} info={info} /> : <BenchEmbedView id={id} info={info} />;
}
