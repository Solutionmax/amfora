import { escapeHtml } from "../../shared/escape-html";
import { CREDIT } from "./credit";
import { logoImg, type MailLogo } from "./logo";

/** A short email: one title, a line of text, a few facts, one button. Every mail the server sends has this shape. */
export interface Notice {
  subject: string;
  /** A few words above the title that say what kind of mail this is. */
  kicker?: string;
  title: string;
  /** May carry the name of a link, which the maker typed: it is escaped. */
  text: string;
  rows?: ReadonlyArray<readonly [label: string, value: string]>;
  button?: { label: string; url: string };
  footer: string;
}

export interface MailBrand {
  appName: string;
  color?: string;
  logo?: MailLogo | null;
  /** Show "Powered by Amfora" under the card. */
  credit?: boolean;
  /** The installation's own line under the card, above the credit: an address or a company name. */
  footerLine?: string;
}

const DEFAULT_COLOR = "#0079d2";
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";
const INK = "#0e2036";
const BODY = "#3a4a5c";
const MUTED = "#7a8696";
const LINE = "#e8e3da";
const SAND = "#f4f1ea";
const PAPER = "#faf8f4";
const WHITE = "#ffffff";
/** Facts show as tiles side by side only when they are few and short; otherwise as a list. */
const MAX_TILES = 3;
const MAX_TILE_CHARS = 11;
/** A logo wider than this (width / height) does not fit in the round seal and stands on its own. */
const MAX_SEAL_RATIO = 1.4;

/** A button only gets a web address, never javascript:, data: or any other kind. */
const isWebUrl = (url: string) => /^https?:\/\/\S+$/i.test(url);

/** Values typed by people can carry line breaks; the plain text part must stay one line per value. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

/** Only a plain hex colour goes into a style attribute; anything else falls back. */
export function safeColor(color: string | undefined): string {
  return color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_COLOR;
}

const channels = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const toHex = (values: number[]) => "#" + values.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
/** A colour part of the way towards another, as a plain hex colour (mail programs do not all know rgba). */
const mix = (from: string, to: string, part: number) => {
  const target = channels(to);
  return toHex(channels(from).map((v, i) => v + (target[i] - v) * part));
};
const luminance = (color: string) =>
  channels(color)
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
/** Text on a fill of the brand colour: white or ink, whichever reads better. A yellow brand gets dark text. */
export const textOn = (fill: string) => (contrast(fill, WHITE) >= contrast(fill, INK) ? WHITE : INK);
/** The brand colour as text on white; a colour too light to read there is darkened. */
const brandText = (color: string) => (contrast(color, WHITE) >= 4.5 ? color : mix(color, INK, 0.6));

const table = (attributes: string, rows: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0"${attributes}>${rows}</table>`;

/** The round seal on top: the logo, or the first letter of the name on the brand colour. */
function sealHtml(brand: MailBrand, color: string): string {
  const logo = brand.logo ?? null;
  if (logo && logo.width / logo.height > MAX_SEAL_RATIO) {
    return table(' align="center"', `<tr><td align="center">${logoImg(logo, brand.appName)}</td></tr>`);
  }
  const letter = Array.from(brand.appName.trim())[0]?.toUpperCase() ?? "";
  const inner = logo
    ? logoImg(logo, brand.appName)
    : letter
      ? table(
          "",
          `<tr><td width="34" height="34" align="center" valign="middle" bgcolor="${color}" style="width: 34px; height: 34px; border-radius: 9px; background-color: ${color}; font-family: ${FONT}; font-size: 17px; font-weight: 800; line-height: 34px; color: ${textOn(color)};">${escapeHtml(letter)}</td></tr>`
        )
      : "";
  if (!inner) return "";
  return table(
    ' align="center"',
    `<tr><td width="62" height="62" align="center" valign="middle" bgcolor="${WHITE}" style="width: 62px; height: 62px; border: 3px solid ${mix(color, WHITE, 0.78)}; border-radius: 50%; background-color: ${WHITE};">${table(' align="center"', `<tr><td>${inner}</td></tr>`)}</td></tr>`
  );
}

function factsHtml(rows: NonNullable<Notice["rows"]>): string {
  if (!rows.length) return "";
  const labels = new Set(rows.map(([label]) => label));
  const asTiles =
    rows.length <= MAX_TILES &&
    labels.size === rows.length &&
    rows.every(([, value]) => value.length <= MAX_TILE_CHARS);
  if (asTiles) {
    const cells = rows
      .map(([label, value], index) => {
        const left = index ? 4 : 0;
        const right = index < rows.length - 1 ? 4 : 0;
        return `<td width="${Math.floor(100 / rows.length)}%" align="center" valign="top" style="padding: 0 ${right}px 0 ${left}px;">${table(
          ` width="100%" bgcolor="${PAPER}" style="border-radius: 12px; background-color: ${PAPER};"`,
          `<tr><td align="center" style="padding: 14px 6px 12px;"><div class="amf-tile" style="font-size: 16px; font-weight: 800; color: ${INK}; white-space: nowrap;">${escapeHtml(value)}</div><div style="margin-top: 4px; font-family: ${MONO}; font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: ${MUTED};">${escapeHtml(label)}</div></td></tr>`
        )}</td>`;
      })
      .join("");
    return table(' width="100%" style="margin: 0 0 26px;"', `<tr>${cells}</tr>`);
  }
  const lines = rows
    .map(([label, value], index) => {
      const border = index ? ` border-top: 1px solid ${LINE};` : "";
      return `<tr><td valign="top" style="padding: 11px 16px; font-size: 13px; color: ${MUTED}; text-align: left;${border}">${escapeHtml(label)}</td><td align="right" valign="top" style="padding: 11px 16px; font-size: 14px; font-weight: 700; color: ${INK}; text-align: right; word-break: break-word;${border}">${escapeHtml(value)}</td></tr>`;
    })
    .join("");
  return table(
    ` width="100%" bgcolor="${PAPER}" style="margin: 0 0 26px; border-radius: 12px; background-color: ${PAPER};"`,
    lines
  );
}

/** The button, and under it the same address as text for when the button does not work. */
function buttonHtml(button: Notice["button"], color: string): string {
  if (!button || !isWebUrl(button.url)) return "";
  const url = escapeHtml(button.url);
  const pill = table(
    ' align="center" style="border-collapse: separate;"',
    `<tr><td align="center" bgcolor="${color}" style="border-radius: 999px; background-color: ${color}; mso-padding-alt: 15px 28px;"><a href="${url}" style="display: block; padding: 15px 28px; border-radius: 999px; font-family: ${FONT}; font-size: 15px; font-weight: 700; color: ${textOn(color)}; text-decoration: none;">${escapeHtml(button.label)}</a></td></tr>`
  );
  return `${pill}
  <p style="margin: 14px 0 0; font-size: 12px; line-height: 1.6; color: ${MUTED}; text-align: center;">Button not working? Paste this link in your browser:<br><a href="${url}" style="font-family: ${MONO}; font-size: 12px; color: ${brandText(color)}; text-decoration: none; word-break: break-all;">${escapeHtml(button.url.replace(/^https?:\/\//i, ""))}</a></p>`;
}

/** Tables and inline styles on purpose: mail programs ignore most of everything else. Ink on sand, one centred card under a round seal. */
export function noticeHtml(notice: Notice, brand: MailBrand): string {
  const color = safeColor(brand.color);
  const footerLine = oneLine(brand.footerLine ?? "");
  const ownLine = footerLine
    ? `
  <p style="margin: 18px 0 0; font-size: 12px; line-height: 1.6; color: ${MUTED}; text-align: center;">${escapeHtml(footerLine)}</p>`
    : "";
  const credit = brand.credit
    ? `
  <p style="margin: ${footerLine ? 4 : 18}px 0 0; font-size: 12px; color: ${MUTED}; text-align: center;">Powered by <a href="${CREDIT.url}" style="color: ${MUTED}; font-weight: 700; text-decoration: none;">${CREDIT.name}</a></p>`
    : "";
  const kicker = notice.kicker
    ? `<p style="margin: 0 0 10px; font-family: ${MONO}; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: ${brandText(color)};">${escapeHtml(notice.kicker)}</p>`
    : "";
  const seal = sealHtml(brand, color);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${escapeHtml(notice.subject)}</title>
  <style>@media (max-width: 480px) { .amf-card { padding-left: 20px !important; padding-right: 20px !important; } .amf-tile { font-size: 14px !important; } }</style>
</head>
<body style="margin: 0; padding: 0; background-color: ${SAND}; font-family: ${FONT}; color: ${BODY}; -webkit-text-size-adjust: 100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${SAND}" style="background-color: ${SAND};">
    <tr>
      <td align="center" style="padding: 36px 14px 40px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 480px;">
          <tr>
            <td class="amf-card" align="center" bgcolor="${WHITE}" style="padding: 34px 34px 30px; border-radius: 22px; background-color: ${WHITE}; text-align: center;">
              ${seal}
              <p style="margin: ${seal ? 14 : 0}px 0 26px; font-size: 13px; font-weight: 700; color: ${INK};">${escapeHtml(brand.appName)}</p>
              ${kicker}
              <h1 style="margin: 0 0 12px; font-size: 26px; line-height: 1.2; font-weight: 800; letter-spacing: -0.015em; color: ${INK};">${escapeHtml(notice.title)}</h1>
              <p style="margin: 0 0 24px; font-size: 15px; line-height: 1.6; color: ${BODY};">${escapeHtml(notice.text)}</p>
              ${factsHtml(notice.rows ?? [])}
              ${buttonHtml(notice.button, color)}
              ${table(' align="center" style="margin: 26px auto 18px;"', `<tr><td width="40" height="2" bgcolor="${mix(color, WHITE, 0.78)}" style="width: 40px; height: 2px; background-color: ${mix(color, WHITE, 0.78)}; font-size: 0; line-height: 0;">&nbsp;</td></tr>`)}
              <p style="margin: 0; font-size: 12px; line-height: 1.6; color: ${MUTED};">${escapeHtml(notice.footer)}</p>
            </td>
          </tr>
        </table>${ownLine}${credit}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** The same content as plain text, for programs and readers that show no HTML. */
export function noticeText(notice: Notice, brand: MailBrand): string {
  const lines = [
    oneLine(brand.appName),
    "",
    ...(notice.kicker ? [oneLine(notice.kicker)] : []),
    oneLine(notice.title),
    "",
    oneLine(notice.text),
  ];
  if (notice.rows?.length) {
    lines.push("", ...notice.rows.map(([label, value]) => `${oneLine(label)}: ${oneLine(value)}`));
  }
  if (notice.button && isWebUrl(notice.button.url)) {
    lines.push("", `${oneLine(notice.button.label)}: ${notice.button.url}`);
  }
  lines.push("", "--", oneLine(notice.footer));
  if (brand.footerLine?.trim()) lines.push("", oneLine(brand.footerLine));
  if (brand.credit) lines.push("", `Powered by ${CREDIT.name}: ${CREDIT.url}`);
  return lines.join("\n");
}

/** Subject, html, text and attachments of a mail: the logo travels inside the message. */
export function noticeMessage(
  notice: Notice,
  brand: MailBrand
): { subject: string; html: string; text: string; attachments: MailLogo["attachment"][] } {
  return {
    subject: notice.subject,
    html: noticeHtml(notice, brand),
    text: noticeText(notice, brand),
    attachments: brand.logo ? [brand.logo.attachment] : [],
  };
}
