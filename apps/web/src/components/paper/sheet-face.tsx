"use client";

import { IconPhoto, IconPlayerPlayFilled } from "@tabler/icons-react";

import { BrandMark } from "@/components/brand/brand-mark";
import { baseName, extensionOf, type SheetKind } from "@/components/paper/sheet-kind";

// Drawn stand-ins, never the contents of the file: line lengths and bar heights are fixed.
const DOC_LINES = [96, 88, 92, 54, 0, 90, 97, 70, 84, 61];
const GRID_ROWS = 11;
const SLIDE_BARS = [34, 46, 40, 62, 74, 100];
const WAVE_BARS = [22, 48, 70, 38, 86, 54, 30, 64, 92, 44, 26, 58, 78, 36, 18];

/**
 * The face of a sheet: what kind of file it is, told as a drawing. A picture shows itself
 * once it has loaded; everything else is a stand-in with the file's own name on it.
 */
export function SheetFace({
  kind,
  name,
  line,
  owner,
  picture,
}: {
  kind: SheetKind;
  name: string;
  /** "PDF · 2.4 MB" */
  line: string;
  /** The installation's name, for the letterhead of a document. */
  owner: string;
  /** Address of the picture itself, when it could be fetched. */
  picture?: string;
}) {
  const title = baseName(name);

  if (kind === "photo") {
    return (
      <span className="pp-photo block h-full">
        <span>{picture ? <img src={picture} alt="" /> : <IconPhoto size={28} stroke={1.5} aria-hidden="true" />}</span>
      </span>
    );
  }

  if (kind === "doc") {
    return (
      <span className="pp-doc block h-full">
        <span className="pp-doc-h">
          <BrandMark />
          {owner}
        </span>
        <b className="pp-doc-t">{title}</b>
        <span className="pp-doc-s">{line}</span>
        {DOC_LINES.map((width, index) =>
          width ? (
            <i key={index} className="pp-ln" style={{ width: `${width}%` }} />
          ) : (
            <i key={index} className="block h-3" />
          )
        )}
      </span>
    );
  }

  if (kind === "grid") {
    return (
      <span className="pp-grid block h-full">
        <b>{title}</b>
        {Array.from({ length: GRID_ROWS }, (_, row) => (
          <span key={row} className="r">
            {Array.from({ length: 5 }, (_, cell) => (
              <i key={cell} style={{ width: cell ? `${55 + ((row * 37 + cell * 53) % 45)}%` : "70%" }} />
            ))}
          </span>
        ))}
      </span>
    );
  }

  if (kind === "slide") {
    return (
      <span className="pp-slide block h-full">
        <small>{line}</small>
        <b>{title}</b>
        <span className="pp-bars">
          {SLIDE_BARS.map((height) => (
            <i key={height} style={{ height: `${height}%` }} />
          ))}
        </span>
      </span>
    );
  }

  if (kind === "film") {
    return (
      <span className="pp-film h-full">
        <small>{line}</small>
        <span>
          <IconPlayerPlayFilled size={22} aria-hidden="true" />
        </span>
      </span>
    );
  }

  if (kind === "wave") {
    return (
      <span className="pp-wave h-full">
        {WAVE_BARS.map((height, index) => (
          <i key={index} style={{ height: `${height}%`, opacity: 0.35 + (height / 100) * 0.65 }} />
        ))}
      </span>
    );
  }

  return (
    <span className={kind === "zip" ? "pp-any pp-zip block h-full" : "pp-any block h-full"}>
      <b>{extensionOf(name) || "file"}</b>
      <span>{title}</span>
      {kind !== "zip" &&
        [92, 80, 88, 46].map((width) => <i key={width} className="pp-ln" style={{ width: `${width}%` }} />)}
    </span>
  );
}
