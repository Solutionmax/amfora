"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { leaveHref, setLeaveInterceptor } from "@/lib/leave-guard";

/** How long a chosen way out is let through without asking again (a full page load takes a moment). */
const LEAVING_MS = 1000;

/**
 * While `active` (unsaved changes), holds back a click on a link to another page of the app and
 * moving by code through `leaveTo`, so the page can ask first; closing the tab or reloading gets
 * the browser's own question. `leave` then goes where the user wanted to go, `stay` forgets it.
 */
export function useLeaveGuard(active: boolean) {
  const router = useRouter();
  const [held, setHeld] = useState<{ go: () => void } | null>(null);
  const leaving = useRef(false);

  useEffect(() => {
    if (!active) return;

    const onClick = (event: MouseEvent) => {
      if (leaving.current) return;
      const found = event.target instanceof Element ? event.target.closest("a[href]") : null;
      const anchor = found instanceof HTMLAnchorElement ? found : null;
      const href = leaveHref(
        event,
        anchor && { href: anchor.href, target: anchor.target, download: anchor.hasAttribute("download") },
        window.location
      );
      if (!href || !anchor) return;
      event.preventDefault();
      // The same link again keeps what it does on a click (a Next link, a menu that closes).
      setHeld({ go: () => (anchor.isConnected ? anchor.click() : router.push(href)) });
    };

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      // Older browsers only ask when a value is set.
      event.returnValue = "";
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    const release = setLeaveInterceptor((href, go) => {
      if (leaving.current || href === window.location.pathname) return false;
      setHeld({ go });
      return true;
    });

    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      release();
    };
  }, [active, router]);

  const stay = useCallback(() => setHeld(null), []);

  const leave = useCallback(() => {
    if (!held) return;
    setHeld(null);
    leaving.current = true;
    held.go();
    window.setTimeout(() => {
      leaving.current = false;
    }, LEAVING_MS);
  }, [held]);

  return { asking: held !== null, stay, leave };
}
