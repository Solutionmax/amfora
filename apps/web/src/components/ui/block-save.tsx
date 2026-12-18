"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { IconAlertCircle } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import type { BlockSaveState } from "@/lib/block-save";
import { cn } from "@/lib/utils";

interface BlockSaveProps {
  state: BlockSaveState;
  /** Fields of the block that differ from what is stored. */
  changes: number;
  /** Why the last save failed, shown after "Not saved." */
  reason?: string;
  /** What to fix before Save works; defaults to the field above the line. */
  invalidText?: string;
  onSave: () => void;
  onDiscard: () => void;
  className?: string;
}

const FOCUSABLE =
  'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Focus the last thing that can take focus before `node`, the way Shift+Tab would go. */
function focusBefore(node: HTMLElement) {
  const before = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      !node.contains(element) &&
      !element.closest("[inert]") &&
      element.getClientRects().length > 0 &&
      node.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING
  );
  before.at(-1)?.focus();
}

/** The tick on Save once the block is saved; it draws itself. */
function Tick() {
  return (
    <svg
      className="bsave-tick"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12l5 5l10 -10" />
    </svg>
  );
}

/**
 * The line under a settings block that opens as soon as the block changes, right under the change:
 * how many fields changed, Discard and Save. Save turns into the confirmation (a green Saved) and
 * the line closes again. A failed save keeps the values and says why, next to Try again.
 */
export function BlockSave({ state, changes, reason, invalidText, onSave, onDiscard, className }: BlockSaveProps) {
  const t = useTranslations();
  const root = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);
  const busy = state === "saving" || state === "saved";

  // Save or Discard pressed from the keyboard: when the line closes, focus goes back into the block
  // instead of to the top of the page.
  useEffect(() => {
    if (state !== "idle" || !returnFocus.current) return;
    returnFocus.current = false;
    const node = root.current;
    const active = document.activeElement;
    if (node && (!active || active === document.body || node.contains(active))) focusBefore(node);
  }, [state]);

  const pressed = (action: () => void) => (event: MouseEvent<HTMLButtonElement>) => {
    returnFocus.current = event.currentTarget.matches(":focus-visible");
    action();
  };
  const problem = (text: ReactNode) => (
    <>
      <IconAlertCircle aria-hidden="true" />
      <span>
        <b>{t("ui.blockSave.notSaved")}</b> {text}
      </span>
    </>
  );

  const message = (() => {
    switch (state) {
      case "dirty":
      case "saving":
        return (
          <>
            <i className="bsave-dot" aria-hidden="true" />
            <span>{t.rich("ui.blockSave.unsaved", { count: changes, b: (chunks) => <b>{chunks}</b> })}</span>
          </>
        );
      case "error":
        return problem(reason);
      case "invalid":
        return problem(invalidText ?? t("ui.blockSave.fixAbove"));
      default:
        return null;
    }
  })();

  // Told by a live region outside the line: a closed line is inert, and inert content is not read.
  const spoken = (() => {
    switch (state) {
      case "dirty":
      case "saving":
        return t.rich("ui.blockSave.unsaved", { count: changes, b: (chunks) => chunks });
      case "saved":
        return t("ui.blockSave.saved");
      case "error":
        return `${t("ui.blockSave.notSaved")} ${reason ?? ""}`;
      case "invalid":
        return `${t("ui.blockSave.notSaved")} ${invalidText ?? t("ui.blockSave.fixAbove")}`;
      default:
        return null;
    }
  })();

  const label = (() => {
    switch (state) {
      case "saving":
        return (
          <>
            <i className="bsave-spin" aria-hidden="true" />
            {t("ui.blockSave.saving")}
          </>
        );
      case "saved":
        return (
          <>
            <Tick />
            {t("ui.blockSave.saved")}
          </>
        );
      case "error":
        return t("ui.blockSave.tryAgain");
      default:
        return t("common.save");
    }
  })();

  return (
    <>
      <div ref={root} className={cn("bsave", className)} data-state={state} inert={state === "idle"}>
        <div className="bsave-in">
          <div className="bsave-row">
            <p className="bsave-msg" aria-hidden="true">
              {message}
            </p>
            <div className="bsave-acts">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="bsave-discard"
                onClick={pressed(onDiscard)}
                disabled={state === "saving"}
              >
                {t("ui.discard")}
              </Button>
              <Button
                type="button"
                size="sm"
                className="bsave-save"
                aria-disabled={busy}
                onClick={busy ? undefined : pressed(onSave)}
              >
                {label}
              </Button>
            </div>
          </div>
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {spoken}
      </p>
    </>
  );
}
