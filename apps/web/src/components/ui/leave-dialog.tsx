"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLeaveGuard } from "@/hooks/use-leave-guard";

/** One unsaved field in the dialog: its name, and old and new when they are short enough to show. */
export interface LeaveChange {
  key: string;
  label: string;
  from?: string;
  to?: string;
}

/** Long enough to see Saved on the block before the page goes. */
const SAVED_PAUSE_MS = 500;

interface LeaveGuardProps {
  /** The part or page being left, as its title. */
  where: string;
  changes: LeaveChange[];
  /** Saves every changed block; true when all of them were saved. */
  onSave: () => Promise<boolean>;
  onDiscard: () => void;
}

/**
 * Asks before a page with unsaved changes is left through the app: what is open, old and new, and
 * Keep editing, Discard changes or Save and leave. A save that fails keeps the user on the page,
 * with the reason on the block.
 */
export function LeaveGuard({ where, changes, onSave, onDiscard }: LeaveGuardProps) {
  const t = useTranslations();
  const guard = useLeaveGuard(changes.length > 0);
  const [saving, setSaving] = useState(false);
  const saveButton = useRef<HTMLButtonElement>(null);

  const discard = () => {
    onDiscard();
    guard.leave();
  };

  const saveAndLeave = async () => {
    setSaving(true);
    const saved = await onSave();
    if (saved) {
      await new Promise((resolve) => setTimeout(resolve, SAVED_PAUSE_MS));
      guard.leave();
    } else {
      guard.stay();
    }
    setSaving(false);
  };

  return (
    <Dialog open={guard.asking && !saving} onOpenChange={(open) => !open && guard.stay()}>
      <DialogContent
        showCloseButton={false}
        className="gap-0 sm:max-w-[480px]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          saveButton.current?.focus();
        }}
      >
        <DialogHeader className="gap-1.5 pr-0">
          <DialogTitle>{t("ui.leave.title")}</DialogTitle>
          <DialogDescription>{t("ui.leave.text", { where, count: changes.length })}</DialogDescription>
        </DialogHeader>
        <ul className="mt-3.5 border-t border-line">
          {changes.map((change) => (
            <li
              key={change.key}
              className="flex justify-between gap-3 border-b border-line py-[9px] text-[13px] text-ink"
            >
              <span className="min-w-0">{change.label}</span>
              {change.from !== undefined && change.to !== undefined && (
                <span className="shrink-0 text-ink-3">
                  {change.from} → {change.to}
                </span>
              )}
            </li>
          ))}
        </ul>
        <DialogFooter className="mt-5">
          <Button type="button" variant="outline" onClick={guard.stay}>
            {t("ui.leave.stay")}
          </Button>
          <Button type="button" variant="destructive" onClick={discard}>
            {t("ui.leave.discard")}
          </Button>
          <Button ref={saveButton} type="button" onClick={() => void saveAndLeave()}>
            {t("ui.leave.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
