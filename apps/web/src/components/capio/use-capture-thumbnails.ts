"use client";

import { isImageFile, useThumbnailUrls } from "@/components/files/use-thumbnail-urls";
import type { Capture } from "@/http/endpoints/capio";
import { captureKind } from "@/lib/capio";

/** A picture shows itself; a recording shows its first frame from the same address. */
const hasPicture = (file: { name: string }) =>
  isImageFile(file) || captureKind(file.name.split(".").pop() ?? "") === "recording";

/** Thumbnail addresses for captures, loaded the way My Files loads its grid. */
export function useCaptureThumbnails(captures: readonly Capture[]) {
  return useThumbnailUrls(captures, hasPicture);
}
