/**
 * Custom CSS is admin-only and pack-gated, but a stolen admin session must not turn it
 * into a loader for outside resources or a way out of the <style> element it lands in.
 */
export const CUSTOM_CSS_MAX_LENGTH = 20480;

/** Browsers decode `\75rl(` as `url(`; the filter has to see what the browser sees. */
function decodeCssEscapes(css: string): string {
  return css
    .replace(/\\([0-9a-fA-F]{1,6})[ \t\n]?/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/\\/g, "");
}

/** Repeats until nothing is left to remove: what goes out may not leave behind something that has to go too. */
function removeAll(css: string): string {
  const next = css
    .replace(/<!--|-->/g, "")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\([^)]*\)?/gi, "")
    .replace(/(behavior|-moz-binding)\s*:[^;}]*/gi, "");
  return next === css ? css : removeAll(next);
}

/**
 * A file of this installation or a picture in the CSS itself. Browsers drop tabs and line ends from
 * an address, so "/<tab>/host" is another server: no white space in a path.
 */
const isLocalUrl = (address: string) => /^\/(?!\/)\S*$/.test(address) || /^data:image\//i.test(address);

/** An address that is not closed, or not written as one, still loads in a browser: the function name goes. */
const localUrlsOnly = (css: string) =>
  css.replace(/url\((?:\s*("[^"]*"|'[^']*'|[^"'()\s]*)\s*\))?/gi, (whole, address?: string) => {
    if (address === undefined) return "none(";
    return isLocalUrl(address.replace(/^["']|["']$/g, "")) ? whole : "none";
  });

export function sanitizeCss(css: string): string {
  return (
    localUrlsOnly(removeAll(decodeCssEscapes(css)))
      // These load an address from a plain string.
      .replace(/[\w-]*(?:image-set|image|src)\(/gi, "none(")
      .replace(/</g, "\\3c ")
      .slice(0, CUSTOM_CSS_MAX_LENGTH)
  );
}
