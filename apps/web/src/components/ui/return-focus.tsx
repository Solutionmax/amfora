"use client";

import * as React from "react";

/** The way back from the dialog that opened last: its opener first, then the openers around that one. */
let lastWayBack: HTMLElement[] = [];

function findWayBack(): HTMLElement[] {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || active === document.body) return [];

  // A menu is gone by the time the dialog closes, the button that opened the menu is not.
  const menuButton = active.closest('[role="menu"]')?.getAttribute("aria-labelledby");
  const opener = (menuButton && document.getElementById(menuButton)) || active;

  // A dialog that takes over from another one goes back past it, to where that one was opened.
  return active.closest('[role="dialog"]') ? [opener, ...lastWayBack] : [opener];
}

/** Inside the dialog, so it looks at the page once per opening and before a field in it takes the focus. */
function WayBack({ into }: { into: React.RefObject<HTMLElement[]> }) {
  React.useState(() => {
    lastWayBack = findWayBack();
    into.current = lastWayBack;
  });
  return null;
}

/**
 * Gives the focus back to what opened a dialog. The library only does that for its own trigger
 * component, while most dialogs here open by state, which left keyboard users at the top of the page.
 */
export function useReturnFocus(onCloseAutoFocus?: (event: Event) => void) {
  const wayBack = React.useRef<HTMLElement[]>([]);

  return {
    wayBack: <WayBack into={wayBack} />,
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      const opener = wayBack.current.find((element) => element.isConnected);
      if (!opener) return;
      event.preventDefault();
      opener.focus();
    },
  };
}
