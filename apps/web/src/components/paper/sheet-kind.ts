/** How a file is drawn as a sheet on the table. Everything unknown is "any". */
export type SheetKind = "photo" | "doc" | "grid" | "slide" | "film" | "wave" | "zip" | "any";

const KINDS: Record<Exclude<SheetKind, "any">, string[]> = {
  photo: ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "ico"],
  doc: ["pdf", "doc", "docx", "txt", "md", "rtf", "odt", "pages"],
  grid: ["xls", "xlsx", "csv", "ods", "numbers"],
  slide: ["ppt", "pptx", "key", "odp"],
  film: ["mp4", "mov", "webm", "mkv", "avi", "m4v"],
  wave: ["mp3", "wav", "m4a", "flac", "aac", "ogg"],
  zip: ["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "dmg", "iso"],
};

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function baseName(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

export function sheetKind(name: string): SheetKind {
  const ext = extensionOf(name);
  for (const [kind, exts] of Object.entries(KINDS) as [SheetKind, string[]][]) {
    if (exts.includes(ext)) return kind;
  }
  return "any";
}

/** Width and height of the paper itself, in the units of the drawing. */
export const SHEET_SIZE: Record<SheetKind | "folder" | "more", { w: number; h: number }> = {
  photo: { w: 250, h: 180 },
  doc: { w: 246, h: 322 },
  grid: { w: 226, h: 292 },
  slide: { w: 292, h: 190 },
  film: { w: 280, h: 176 },
  wave: { w: 250, h: 150 },
  zip: { w: 220, h: 270 },
  any: { w: 220, h: 270 },
  folder: { w: 250, h: 190 },
  more: { w: 200, h: 240 },
};

export const MAX_SHEETS = 5;

export interface Slot {
  /** The middle of the sheet. */
  x: number;
  y: number;
  /** Degrees. */
  r: number;
  z: number;
}

/** Where the sheets lie, by how many there are. The first one is on top. */
export const TABLES: Record<number, { width: number; height: number; slots: Slot[] }> = {
  1: { width: 560, height: 470, slots: [{ x: 280, y: 215, r: -1.5, z: 1 }] },
  2: {
    width: 760,
    height: 560,
    slots: [
      { x: 500, y: 290, r: 2.5, z: 3 },
      { x: 250, y: 250, r: -4, z: 2 },
    ],
  },
  3: {
    width: 880,
    height: 600,
    slots: [
      { x: 440, y: 310, r: 1.5, z: 4 },
      { x: 220, y: 210, r: -5, z: 2 },
      { x: 680, y: 200, r: 5, z: 2 },
    ],
  },
  4: {
    width: 880,
    height: 640,
    slots: [
      { x: 470, y: 300, r: 1.5, z: 4 },
      { x: 250, y: 190, r: -5, z: 2 },
      { x: 690, y: 150, r: 5, z: 2 },
      { x: 720, y: 450, r: -3, z: 3 },
    ],
  },
  5: {
    width: 880,
    height: 640,
    slots: [
      { x: 511, y: 287, r: 1.5, z: 4 },
      { x: 343, y: 176, r: -5, z: 2 },
      { x: 698, y: 135, r: 5, z: 2 },
      { x: 741, y: 432, r: -3, z: 3 },
      { x: 153, y: 467, r: -8, z: 1 },
    ],
  },
};

/** The table for a number of things to show: at most five sheets, the last one a pile when there are more. */
export function tableFor(count: number): { width: number; height: number; slots: Slot[] } {
  return TABLES[Math.min(MAX_SHEETS, Math.max(1, count))];
}
