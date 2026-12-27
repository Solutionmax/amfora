"use client";

import type { CSSProperties, ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { IconX } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useReturnFocus } from "@/components/ui/return-focus";
import { cn } from "@/lib/utils";

/**
 * A panel that slides over the page from the right, on a light scrim: one place to make or change
 * something. Head with title and a quiet line, a body that scrolls, a foot that stays. On a phone
 * it is the whole screen.
 */
export function SidePanel({
  open,
  onOpenChange,
  title,
  description,
  width = 640,
  children,
  footer,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Width on larger screens, in pixels. */
  width?: number;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("common");
  const returnFocus = useReturnFocus();

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[rgba(14,32,54,0.14)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 dark:bg-black/45" />
        <DialogPrimitive.Content
          style={{ "--panel": `${width}px` } as CSSProperties}
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col bg-surface outline-none sm:w-[min(var(--panel),100vw)]",
            "shadow-[-1px_0_0_var(--line),-30px_0_60px_-34px_rgba(14,32,54,0.4)] dark:shadow-[-1px_0_0_var(--line),-30px_0_60px_-30px_rgba(0,0,0,0.8)]",
            "data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=closed]:duration-200 data-[state=open]:duration-300",
            className
          )}
          onCloseAutoFocus={returnFocus.onCloseAutoFocus}
        >
          {returnFocus.wayBack}
          <div className="flex items-start gap-3.5 px-4 pb-1.5 pt-5 sm:px-8 sm:pt-7">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="font-display text-[21px] font-bold leading-tight tracking-[-0.015em] sm:text-[22px]">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description asChild>
                  <div className="mt-1 text-[13px] text-ink-3">{description}</div>
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label={t("close")} className="-mr-2.5 -mt-1">
                <IconX />
              </Button>
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 sm:px-8">{children}</div>
          {footer && (
            <div className="flex items-center gap-2 border-t border-line bg-surface px-4 py-3 sm:px-8 sm:py-3.5 max-sm:[&>button]:flex-1">
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** A part of a panel form: a mono label on the left, the fields on the right (stacked on a phone). */
export function PanelSection({
  label,
  children,
  flat,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  /** For a part whose first line is a switch, not a field: the label sits higher. */
  flat?: boolean;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "grid gap-2.5 border-t border-line py-[18px] sm:grid-cols-[118px_minmax(0,1fr)] sm:gap-[22px]",
        className
      )}
    >
      <h3
        className={cn(
          "font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-3",
          flat ? "sm:pt-0.5" : "sm:pt-[11px]"
        )}
      >
        {label}
      </h3>
      <div className="grid min-w-0 content-start gap-3.5">{children}</div>
    </section>
  );
}
