import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { fetchAppInfo } from "@/lib/app-info.server";
import { DEFAULT_BRAND } from "@/lib/brand";
import { fetchEmbedInfo } from "@/lib/embed-info.server";
import { requestBaseUrl } from "@/lib/request-base-url";
import { EmbedView } from "./components/embed-view";

interface EmbedPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: EmbedPageProps): Promise<Metadata> {
  const { id } = await params;
  // An embed link is handed out to be embedded, not to be found through a search engine.
  const robots = { index: false, follow: false };

  const info = await fetchEmbedInfo(id);
  if (!info) {
    const t = await getTranslations();
    return { title: t("public.state.missing.title"), robots };
  }

  const [appInfo, baseUrl] = await Promise.all([fetchAppInfo(), requestBaseUrl()]);
  const appName = appInfo.appName || DEFAULT_BRAND.name;
  const title = `${info.name} · ${appName}`;
  const pageUrl = `${baseUrl}/e/${id}`;
  const media = [{ url: `${pageUrl}?raw=1` }];

  return {
    title,
    robots,
    openGraph: {
      title: info.name,
      url: pageUrl,
      siteName: appName,
      type: "website",
      ...(info.kind === "image" ? { images: [{ ...media[0], alt: info.name }] } : {}),
      ...(info.kind === "video" ? { videos: media } : {}),
      ...(info.kind === "audio" ? { audio: media } : {}),
    },
    twitter: {
      card: info.kind === "image" ? "summary_large_image" : "summary",
      title: info.name,
      ...(info.kind === "image" ? { images: [media[0].url] } : {}),
    },
  };
}

/** An embed link opened as a page in a browser. Reached through a rewrite of /e/{id}, see next.config.ts. */
export default async function EmbedPage({ params }: EmbedPageProps) {
  const { id } = await params;
  const info = await fetchEmbedInfo(id);
  if (!info) notFound();

  return <EmbedView id={id} info={info} />;
}
