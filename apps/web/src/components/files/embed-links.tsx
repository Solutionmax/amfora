"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { SubHeading } from "@/components/ui/line-list";
import { getEmbedInfo } from "@/http/endpoints/files";
import { EmbedCodeDisplay } from "./embed-code-display";
import { MediaEmbedLink } from "./media-embed-link";

interface EmbedLinksProps {
  fileId: string;
  fileName: string;
  /** Set for a picture: that one gets the HTML and BBCode as well. */
  imageUrl?: string;
  /** Tell the owner what is needed when nobody could open the links yet. */
  isOwner: boolean;
}

/** The links to embed a file, only when the server hands the file out to anybody who has them. */
export function EmbedLinks({ fileId, fileName, imageUrl, isOwner }: EmbedLinksProps) {
  const t = useTranslations("embedCode");
  const [isOpen, setIsOpen] = useState<boolean | null>(null);

  useEffect(() => {
    let isCurrent = true;
    setIsOpen(null);
    getEmbedInfo(fileId).then(
      () => isCurrent && setIsOpen(true),
      () => isCurrent && setIsOpen(false)
    );
    return () => {
      isCurrent = false;
    };
  }, [fileId]);

  if (isOpen && imageUrl) return <EmbedCodeDisplay imageUrl={imageUrl} fileName={fileName} fileId={fileId} />;
  if (isOpen) return <MediaEmbedLink fileId={fileId} />;
  if (isOpen === null || !isOwner) return null;
  return (
    <section className="mt-5 grid gap-2 border-t border-line pt-4">
      <SubHeading>{t("title")}</SubHeading>
      <p className="text-[12.5px] text-ink-3">{t("needsOpenShare")}</p>
    </section>
  );
}
