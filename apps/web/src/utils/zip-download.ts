import JSZip from "jszip";

import { zipEntryNames } from "./zip-entries";

/** A file with its path in the zip. Without a url it is an empty folder. */
interface DownloadItem {
  url: string | null;
  name: string;
}

/** Fetches every file and puts it in a zip. One that cannot be fetched stops the whole. */
export async function buildZip(items: DownloadItem[]): Promise<JSZip> {
  const zip = new JSZip();
  const names = zipEntryNames(items.map((item) => item.name));

  await Promise.all(
    items.map(async (item, index) => {
      if (item.url === null) {
        zip.folder(names[index]);
        return;
      }
      const response = await fetch(item.url);
      if (!response.ok) throw new Error(`Failed to download ${item.name}`);
      // An ArrayBuffer and not a Blob, which only a browser can read back.
      zip.file(names[index], await response.arrayBuffer());
    })
  );
  return zip;
}

/**
 * Downloads multiple files and creates a ZIP archive in the browser
 * @param items Array of items with presigned URLs and file names
 * @param zipName Name for the ZIP file
 */
export async function downloadFilesAsZip(items: DownloadItem[], zipName: string): Promise<void> {
  const zip = await buildZip(items);

  // Generate ZIP file
  const zipBlob = await zip.generateAsync({ type: "blob" });

  // Trigger download
  const url = URL.createObjectURL(zipBlob);
  const link = document.createElement("a");
  link.href = url;
  link.download = zipName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Downloads a single file directly
 * @param url Presigned URL
 * @param fileName File name
 */
export async function downloadFile(url: string, fileName: string): Promise<void> {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
