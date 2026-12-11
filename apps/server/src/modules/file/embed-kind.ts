/** What the public embed endpoint serves, and nothing else: pictures, video and sound. */
export type EmbedKind = "image" | "video" | "audio";

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico", "avif"];
const VIDEO_EXTENSIONS = ["mp4", "webm", "ogg", "mov", "avi", "mkv", "flv", "wmv"];
const AUDIO_EXTENSIONS = ["mp3", "wav", "ogg", "m4a", "flac", "aac", "wma"];

/**
 * The kind of media behind a file extension, or null when the file may not be embedded.
 * An .ogg file goes out as audio/ogg, so it counts as sound here too.
 */
export function embedKindOf(extension: string): EmbedKind | null {
  const ext = extension.toLowerCase();
  if (IMAGE_EXTENSIONS.includes(ext)) return "image";
  if (AUDIO_EXTENSIONS.includes(ext)) return "audio";
  if (VIDEO_EXTENSIONS.includes(ext)) return "video";
  return null;
}
