"use client";

import { IconInbox } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { FilterTabs } from "@/components/calm/filter-tabs";
import { ListRow } from "@/components/calm/list-row";
import { SearchField } from "@/components/calm/search-field";
import { linkStatus } from "@/components/general/share-tags";
import { Skeleton } from "@/components/ui/skeleton";
import { reverseShareUrl, type ReverseShare } from "../hooks/use-reverse-shares";
import { matchesFilter, RECEIVE_FILTERS, type ReceiveFilter } from "../lib/receive-format";
import { useReceiveState } from "./receive-detail";
import { LoadError } from "./receive-states";

/** More links than this and a search field shows up above them. */
const SEARCH_FROM = 8;

interface ReceiveListProps {
  all: ReverseShare[];
  items: ReverseShare[];
  selectedId: string | null;
  isLoading: boolean;
  error: string | null;
  filter: ReceiveFilter;
  search: string;
  onFilterChange: (filter: ReceiveFilter) => void;
  onSearchChange: (value: string) => void;
  onSelect: (id: string) => void;
  onRetry: () => void;
}

/** The narrow column: All, Active, Inactive, and the links with how many files came in. */
export function ReceiveList({
  all,
  items,
  selectedId,
  isLoading,
  error,
  filter,
  search,
  onFilterChange,
  onSearchChange,
  onSelect,
  onRetry,
}: ReceiveListProps) {
  const t = useTranslations();
  const state = useReceiveState();

  const sub = (item: ReverseShare) => {
    const url = reverseShareUrl(item);
    const isOpen = linkStatus({ expiration: item.expiration, isActive: item.isActive }) === "neverExpires";
    if (isOpen && url) return <span className="font-mono text-[12px]">{url.replace(/^https?:\/\//, "")}</span>;
    return state(item);
  };

  return (
    <>
      <FilterTabs
        className="mb-3"
        label={t("reverseShares.calm.filterLabel")}
        value={filter}
        onChange={onFilterChange}
        tabs={RECEIVE_FILTERS.map((option) => ({
          id: option,
          label: t(`reverseShares.calm.filters.${option}`),
          count: isLoading ? undefined : all.filter((item) => matchesFilter(item, option)).length,
        }))}
      />
      {all.length > SEARCH_FROM && (
        <SearchField
          className="mb-2"
          value={search}
          onChange={onSearchChange}
          placeholder={t("reverseShares.search.placeholder")}
        />
      )}
      {isLoading ? (
        <div aria-hidden="true" className="grid gap-4 pt-3">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-9 w-full" />
          ))}
        </div>
      ) : error ? (
        <LoadError message={error} onRetry={onRetry} />
      ) : items.length === 0 ? (
        <p className="py-6 text-[13px] text-ink-3">{t("reverseShares.calm.noMatches")}</p>
      ) : (
        <nav aria-label={t("reverseShares.pageTitle")} className="[&>*:first-child]:before:hidden">
          {items.map((item) => (
            <ListRow
              key={item.id}
              icon={<IconInbox />}
              title={item.name || t("reverseShares.card.untitled")}
              sub={sub(item)}
              end={
                <span className="text-[13px] tabular-nums text-ink-2">
                  {t("reverseShares.calm.inCount", { count: item.files?.length ?? 0 })}
                </span>
              }
              selected={item.id === selectedId}
              onSelect={() => onSelect(item.id)}
            />
          ))}
        </nav>
      )}
    </>
  );
}
