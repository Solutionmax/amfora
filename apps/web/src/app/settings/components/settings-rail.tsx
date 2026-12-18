"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  IconDatabase,
  IconKey,
  IconLayoutGrid,
  IconLock,
  IconLogin2,
  IconMail,
  IconPalette,
  IconSearch,
  IconWebhook,
  IconWorld,
} from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { useUpdateStatus } from "@/hooks/use-update-status";
import { leaveTo } from "@/lib/leave-guard";
import { menuLevel } from "@/lib/update-notices";
import { cn } from "@/lib/utils";
import { blockText, fieldTitle, partHref, partKeys, PARTS, RAIL_SECTIONS, type PartId } from "../constants";
import { searchSettings, type SearchEntry } from "../search";

export const PART_ICONS: Record<PartId | "overview", typeof IconWorld> = {
  overview: IconLayoutGrid,
  general: IconWorld,
  storage: IconDatabase,
  email: IconMail,
  "sign-in": IconLock,
  "external-sign-in": IconLogin2,
  secrets: IconKey,
  activity: IconWebhook,
  customization: IconPalette,
};

/** Words that are not a field of a part but should still find it, under `admin.settings.search`. */
const EXTRA_WORDS: Partial<Record<PartId, readonly string[]>> = {
  general: ["address", "version", "update"],
  "external-sign-in": ["providers", "sso"],
  customization: [
    "name",
    "tagline",
    "logo",
    "accent",
    "corners",
    "font",
    "theme",
    "cover",
    "linkPreview",
    "credit",
    "mailFooter",
    "brandPack",
    "background",
    "customCss",
  ],
};

function useSearchEntries(): SearchEntry[] {
  const t = useTranslations();
  return useMemo(
    () =>
      PARTS.flatMap((part) => {
        const where = t(`admin.settings.parts.${part.id}.title`);
        const at = (label: string): SearchEntry => ({ part: part.id, label, where });
        return [
          at(where),
          ...part.blocks.map((block) => at(blockText(t, block.id, "title"))),
          ...partKeys(part).map((key) => at(fieldTitle(t, key))),
          ...(EXTRA_WORDS[part.id] ?? []).map((word) => at(t(`admin.settings.search.${word}`))),
        ];
      }),
    [t]
  );
}

/** "Find a setting": type, pick with the arrows or the mouse, Enter opens the part. "/" jumps here. */
export function FindSetting({ shortcut = false, className }: { shortcut?: boolean; className?: string }) {
  const t = useTranslations();
  const router = useRouter();
  const entries = useSearchEntries();
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const results = useMemo(() => searchSettings(entries, query), [entries, query]);
  const expanded = open && query.trim() !== "";

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.closest("input, textarea, select, [contenteditable='true']");
      if (event.key !== "/" || typing || event.metaKey || event.ctrlKey || event.altKey) return;
      event.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  const go = (entry: SearchEntry | undefined) => {
    if (!entry) return;
    setQuery("");
    setOpen(false);
    const href = partHref(entry.part);
    leaveTo(href, () => router.push(href));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (results.length ? (current + step + results.length) % results.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(results[active]);
    } else if (event.key === "Escape") {
      setQuery("");
      setOpen(false);
    }
  };

  return (
    <div className={cn("relative", className)}>
      <label className="flex h-9 items-center gap-2 rounded-lg border border-line-2 bg-surface pl-2.5 pr-2 text-[13px] text-ink-3 transition-shadow focus-within:border-primary focus-within:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_15%,transparent)]">
        <IconSearch className="size-[15px] shrink-0 text-ink-icon" aria-hidden="true" />
        <span className="sr-only">{t("admin.settings.find")}</span>
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={expanded && results[active] ? `${listId}-${active}` : undefined}
          value={query}
          placeholder={t("admin.settings.find")}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-3"
        />
        {shortcut && !query && (
          <kbd className="mono rounded-[5px] border border-line px-1.5 text-[11px] leading-[18px] text-ink-3">/</kbd>
        )}
      </label>
      {expanded && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("admin.settings.find")}
          className="absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-80 overflow-y-auto rounded-[10px] bg-surface p-1 shadow-[0_0_0_1px_var(--line),0_12px_28px_-12px_rgba(14,32,54,.3)]"
        >
          {results.length === 0 ? (
            <li className="px-2.5 py-2 text-[13px] text-ink-3">{t("admin.settings.findNothing")}</li>
          ) : (
            results.map((entry, index) => (
              <li
                key={`${entry.part}:${entry.label}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => {
                  event.preventDefault();
                  go(entry);
                }}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  "flex cursor-pointer items-baseline justify-between gap-3 rounded-[7px] px-2.5 py-2 text-[13px]",
                  index === active && "bg-surface-2"
                )}
              >
                <span className="truncate font-medium text-ink">{entry.label}</span>
                <span className="shrink-0 text-[12px] text-ink-3">{entry.where}</span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

/** The dot on General has the colour of the update notices: red, amber or blue. */
const DOT = { required: "bg-bad", recommended: "bg-warn", available: "bg-primary" } as const;

/** The quiet column on the left of the settings area: find, overview and every part by section. */
export function SettingsRail() {
  const t = useTranslations();
  const pathname = usePathname();
  const update = useUpdateStatus((store) => store.status);

  const item = (id: PartId | "overview") => {
    const href = id === "overview" ? "/settings" : partHref(id);
    const on = pathname === href;
    const Icon = PART_ICONS[id];
    const level = id === "general" ? menuLevel(update) : null;
    return (
      <Link
        key={id}
        href={href}
        aria-current={on ? "page" : undefined}
        className={cn(
          "flex h-[34px] items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35",
          on
            ? "bg-surface-2 font-semibold text-ink [&_svg]:text-primary"
            : "text-ink-2 hover:bg-surface-2 hover:text-ink"
        )}
      >
        <Icon className="size-4 shrink-0 text-ink-icon" strokeWidth={1.8} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{t(`admin.settings.parts.${id}.title`)}</span>
        {level && (
          <i className={cn("size-1.5 shrink-0 rounded-full", DOT[level])} title={t("admin.settings.updateDot")}>
            <span className="sr-only">{t("admin.settings.updateDot")}</span>
          </i>
        )}
      </Link>
    );
  };

  return (
    <nav aria-label={t("settings.pageTitle")} className="flex flex-col gap-0.5">
      <FindSetting shortcut className="mb-3" />
      {item("overview")}
      {RAIL_SECTIONS.map((section) => (
        <div key={section} className="flex flex-col gap-0.5">
          <span className="mono px-2.5 pb-1.5 pt-[18px] text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-3">
            {t(`admin.settings.sections.${section}`)}
          </span>
          {PARTS.filter((part) => part.section === section).map((part) => item(part.id))}
        </div>
      ))}
    </nav>
  );
}
