"use client";

import Link from "next/link";

import { BrandMark } from "@/components/brand/brand-mark";
import { usePublicPreview } from "@/components/brand/public-preview";
import { LanguageSwitcher } from "@/components/general/language-switcher";
import { ModeToggle } from "@/components/general/mode-toggle";
import { useAppInfo } from "@/contexts/app-info-context";
import { cn } from "@/lib/utils";

/** Language and light or dark, in one pill. */
export function Tools({ className }: { className?: string }) {
  return (
    <div
      className={cn("flex shrink-0 items-center gap-0.5 rounded-full border border-line bg-surface px-1", className)}
    >
      <LanguageSwitcher />
      <ModeToggle />
    </div>
  );
}

/** The installation's mark and name, as a link to the start page. */
export function Brand({ className }: { className?: string }) {
  const { appName } = useAppInfo();
  const name = usePublicPreview()?.name ?? appName;
  return (
    <Link href="/" className={cn("flex min-w-0 items-center gap-2.5 text-ink no-underline", className)}>
      <BrandMark className="size-8 shrink-0 text-primary" />
      <span className="truncate font-display text-base font-semibold tracking-[-0.01em]">{name}</span>
    </Link>
  );
}
