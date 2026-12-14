"use client";

import { useEffect, useRef, useState } from "react";

import { isScanBlocked, type ScanStatus } from "@/components/files/scan-status";
import { getCachedDownloadUrl } from "@/lib/download-url-cache";

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".gif", ".webp"];

/** A picture the browser can show as it is. */
export const isImageFile = (file: { name: string }) =>
  IMAGE_EXTENSIONS.some((ext) => file.name.toLowerCase().endsWith(ext));

interface ThumbnailFile {
  id: string;
  name: string;
  objectName: string;
  scanStatus?: ScanStatus | null;
}

/**
 * Loads the URLs the file grid shows as thumbnails, once per file, through the shared download
 * URL cache. `accepts` picks which files get one; keep it a stable (module level) function.
 */
export function useThumbnailUrls(
  files: readonly ThumbnailFile[],
  accepts: (file: ThumbnailFile) => boolean = isImageFile
) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const requested = useRef<Set<string>>(new Set());
  // Mounted for the life of the component, not per run of the effect below: a request is made
  // once per file, so its answer must still land after the list was handed over again.
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    const pending = files.filter((file) => accepts(file) && !isScanBlocked(file) && !requested.current.has(file.id));

    pending.forEach((file) => {
      requested.current.add(file.id);
      getCachedDownloadUrl(file.objectName)
        .then((url) => {
          if (isMounted.current) setUrls((prev) => ({ ...prev, [file.id]: url }));
        })
        .catch((error) => {
          requested.current.delete(file.id);
          console.error(`Failed to load preview for ${file.name}:`, error);
        });
    });
  }, [files, accepts]);

  return urls;
}
