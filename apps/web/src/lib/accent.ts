/** The accent of a new installation. The stylesheet has its own light and dark shade of it. */
export const DEFAULT_ACCENT = "#0079d2";

/**
 * How far the accent must stand out from the page itself. A little over the 4.5 to 1 that text
 * needs, because the same shade is also read on grey and on its own soft tint (accent.test.ts).
 */
const LIGHT = { page: "#ffffff", contrast: 5, step: -1 };
const DARK = { page: "#0d1520", contrast: 5.8, step: 1 };

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast between two colours as WCAG counts it, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

function toHsl(hex: string) {
  const [r, g, b] = channels(hex);
  const max = Math.max(r, g, b);
  const spread = max - Math.min(r, g, b);
  const lightness = max - spread / 2;
  const saturation = spread === 0 ? 0 : spread / (1 - Math.abs(2 * lightness - 1));
  const sector =
    spread === 0 ? 0 : max === r ? ((g - b) / spread) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return { hue: (sector * 60 + 360) % 360, saturation, percent: Math.round(lightness * 100) };
}

function fromHsl(hue: number, saturation: number, percent: number): string {
  const lightness = percent / 100;
  const reach = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    const value = lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** The same hue, only as much darker or lighter as reading it takes. */
function readableOn({ page, contrast: wanted, step }: typeof LIGHT, color: string): string {
  if (contrast(color, page) >= wanted) return color;
  const { hue, saturation, percent } = toHsl(color);
  for (let next = percent + step; next > 0 && next < 100; next += step) {
    const shade = fromHsl(hue, saturation, next);
    if (contrast(shade, page) >= wanted) return shade;
  }
  return step < 0 ? "#000000" : "#ffffff";
}

/**
 * The shades of an accent for the light and for the dark theme. Nothing for the default, which
 * leaves the stylesheet's own; anything but a hex colour is passed on as it is.
 */
export function accentShades(color: string): { light: string; dark: string } | null {
  const value = color.trim().toLowerCase();
  if (!value || value === DEFAULT_ACCENT) return null;
  const hex = value.replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/, "#$1$1$2$2$3$3");
  if (!/^#[0-9a-f]{6}$/.test(hex)) return { light: color, dark: color };
  return { light: readableOn(LIGHT, hex), dark: readableOn(DARK, hex) };
}
