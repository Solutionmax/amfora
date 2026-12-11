"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { IconArrowLeft } from "@tabler/icons-react";

import { FileManagerLayout } from "@/components/layout/file-manager-layout";

/**
 * An administrator page: the usual frame with its own header, so a page can have a way back above
 * the title and a photo next to it.
 */
export function AdminPage({
  title,
  subline,
  crumb,
  lead,
  actions,
  children,
}: {
  title: string;
  subline?: ReactNode;
  crumb?: { href: string; label: string };
  /** Drawn before the title, such as a photo. */
  lead?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <FileManagerLayout title={title} variant="bare">
      <div className="w-full max-w-[1208px] px-4 pb-28 pt-7 sm:px-8 lg:px-14 lg:pt-11">
        <header className="flex flex-wrap items-end justify-between gap-x-5 gap-y-4">
          <div className="min-w-0">
            {crumb && (
              <Link
                href={crumb.href}
                className="mb-2.5 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-ink-3 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
              >
                <IconArrowLeft className="size-[15px] text-ink-icon" aria-hidden="true" />
                {crumb.label}
              </Link>
            )}
            <div className="flex min-w-0 items-center gap-4">
              {lead}
              <div className="min-w-0">
                <h1 className="truncate font-display text-[26px] font-bold leading-tight tracking-[-0.02em] lg:text-[30px]">
                  {title}
                </h1>
                {subline && <p className="mt-1.5 text-ink-3">{subline}</p>}
              </div>
            </div>
          </div>
          {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
        </header>
        {children}
      </div>
    </FileManagerLayout>
  );
}
