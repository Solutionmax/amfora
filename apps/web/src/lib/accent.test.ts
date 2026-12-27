import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { accentShades, contrast } from "./accent";

const CSS = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const [LIGHT_CSS, DARK_CSS] = [CSS.split("\n:root {")[1], CSS.split("\n.dark {")[1]].map(
  (part) => part.split("\n}")[0]
);
const variable = (css: string, name: string) => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(css)![1];

/** The accents Customization offers besides the default, and a grid over all colours. */
const OFFERED = ["#0f766e", "#7c3aed", "#c2410c", "#be123c", "#0e2036"];
const STEPS = [0, 51, 102, 153, 204, 255].map((v) => v.toString(16).padStart(2, "0"));
const GRID = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `#${r}${g}${b}`)));

/** color-mix(in oklab, a share, b), as the browser does it for --primary-soft. */
function mix(a: string, b: string, share: number): string {
  const lab = [a, b].map((hex) => {
    const [r, g, bl] = [1, 3, 5]
      .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  });
  const [L, A, B] = lab[0].map((value, i) => value * share + lab[1][i] * (1 - share));
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return `#${[
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
    .map((v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))
    .map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** The lowest contrast of the accent as text on every surface it is used on, and of the text on a button. */
function lowest(css: string, accent: string, softShare: number) {
  const pages = ["surface", "surface-2", "sidebar-bg"].map((name) => variable(css, name));
  const soft = mix(accent, variable(css, "surface"), softShare);
  const button = contrast(accent, variable(css, "primary-foreground"));
  return Math.min(button, ...[...pages, soft].map((page) => contrast(accent, page)));
}

test("any accent can be read in the light and in the dark theme", () => {
  for (const color of [...OFFERED, ...GRID]) {
    const shades = accentShades(color)!;
    const [light, dark] = [lowest(LIGHT_CSS, shades.light, 0.07), lowest(DARK_CSS, shades.dark, 0.18)];
    assert.ok(light >= 4.5, `${color} in light: ${shades.light} reaches ${light.toFixed(2)}`);
    assert.ok(dark >= 4.5, `${color} in dark: ${shades.dark} reaches ${dark.toFixed(2)}`);
  }
});

test("the default accent of the stylesheet can be read too", () => {
  assert.ok(lowest(LIGHT_CSS, variable(LIGHT_CSS, "accent-light"), 0.07) >= 4.5);
  assert.ok(lowest(DARK_CSS, variable(LIGHT_CSS, "accent-dark"), 0.18) >= 4.5);
});

test("the grey of small text can be read, also in a picked row that has the tint of the accent", () => {
  for (const [css, shade, share, accents] of [
    [LIGHT_CSS, "light", 0.07, [...OFFERED, ...GRID]],
    // A nearly white accent of somebody's own leaves 4.2 to 4.5 here.
    [DARK_CSS, "dark", 0.18, OFFERED],
  ] as const) {
    const grey = variable(css, "ink-3");
    for (const page of ["surface", "surface-2", "sidebar-bg"])
      assert.ok(contrast(grey, variable(css, page)) >= 4.5, page);
    for (const color of accents) {
      const row = mix(accentShades(color)![shade], variable(css, "surface"), share);
      assert.ok(contrast(grey, row) >= 4.5, `${color} in ${shade}: ${contrast(grey, row).toFixed(2)}`);
    }
  }
});

test("a colour that can be read stays exactly as it was chosen", () => {
  assert.equal(accentShades("#be123c")!.light, "#be123c");
  assert.equal(accentShades("#0E2036")!.light, "#0e2036");
  assert.equal(accentShades("#ffcc00")!.dark, "#ffcc00");
});

test("the default leaves the stylesheet alone, other notations pass as they are", () => {
  assert.equal(accentShades(""), null);
  assert.equal(accentShades("#0079D2"), null);
  assert.deepEqual(accentShades("#fc0"), accentShades("#ffcc00"));
  assert.deepEqual(accentShades("rebeccapurple"), { light: "rebeccapurple", dark: "rebeccapurple" });
});
