/**
 * Leaving a page with unsaved changes. A click on a link inside the app is held back so the page can
 * ask first (hooks/use-leave-guard.ts); closing the tab or reloading gets the browser's own question.
 * Code that moves to another page by itself (the settings search) goes through `leaveTo`.
 */

interface ClickLike {
  button: number;
  defaultPrevented: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

interface AnchorLike {
  href: string;
  target: string;
  download: boolean;
}

interface Here {
  href: string;
  origin: string;
  pathname: string;
  search: string;
}

/**
 * Where a click on a link would take this tab, or null when the page has nothing to ask: another
 * tab or window, a download, another site (the browser asks for that one), or this same page.
 */
export function leaveHref(click: ClickLike, anchor: AnchorLike | null, here: Here): string | null {
  if (!anchor || click.defaultPrevented || click.button !== 0) return null;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null;
  if (anchor.download || (anchor.target !== "" && anchor.target !== "_self")) return null;

  let url: URL;
  try {
    url = new URL(anchor.href, here.href);
  } catch {
    return null;
  }
  if (url.origin !== here.origin) return null;
  if (url.pathname === here.pathname && url.search === here.search) return null;

  return `${url.pathname}${url.search}${url.hash}`;
}

/** Asks before `go` runs; true when it took over. Set by the page that has unsaved changes. */
type Interceptor = (href: string, go: () => void) => boolean;

let interceptor: Interceptor | null = null;

/** Sets the page's question; the returned function takes it away again, unless another page set its own since. */
export function setLeaveInterceptor(next: Interceptor): () => void {
  interceptor = next;
  return () => {
    if (interceptor === next) interceptor = null;
  };
}

/** Moves to `href` through `go`, unless a page with unsaved changes asks first. */
export function leaveTo(href: string, go: () => void): void {
  if (!interceptor || !interceptor(href, go)) go();
}
