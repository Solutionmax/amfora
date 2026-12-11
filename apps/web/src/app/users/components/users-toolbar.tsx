import { IconSearch } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { USER_FILTERS, type UserFilter } from "../lib/filter-users";

const FILTER_LABEL: Record<UserFilter, string> = {
  all: "users.calm.filters.all",
  active: "users.calm.filters.active",
  admins: "users.calm.filters.admins",
  deactivated: "users.calm.filters.deactivated",
};

/** Search on the left, text tabs with how many each holds on the right. Under each other on a phone. */
export function UsersToolbar({
  filter,
  onFilter,
  search,
  onSearch,
  counts,
}: {
  filter: UserFilter;
  onFilter: (filter: UserFilter) => void;
  search: string;
  onSearch: (value: string) => void;
  counts: Record<UserFilter, number>;
}) {
  const t = useTranslations();

  return (
    <div className="mt-[22px] flex flex-col gap-3.5 pb-1.5 lg:mt-[30px] lg:flex-row lg:items-center lg:justify-between lg:gap-6">
      <label className="flex h-[42px] w-full items-center gap-[9px] rounded-lg border border-line-2 bg-surface px-3 transition-shadow focus-within:border-primary focus-within:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_15%,transparent)] lg:h-[38px] lg:w-[320px]">
        <IconSearch className="size-4 shrink-0 text-ink-icon" aria-hidden="true" />
        <span className="sr-only">{t("users.calm.searchLabel")}</span>
        <input
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={t("admin.users.search")}
          className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-ink-3"
        />
      </label>
      <div
        role="group"
        aria-label={t("users.calm.filters.label")}
        className="-mb-px flex gap-[18px] overflow-x-auto border-b border-line lg:gap-[22px] lg:border-b-0"
      >
        {USER_FILTERS.map((value) => {
          const active = value === filter;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter(value)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 py-2 text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35",
                active ? "border-ink text-ink" : "border-transparent text-ink-3 hover:text-ink"
              )}
            >
              {t(FILTER_LABEL[value])}
              <span className={cn("mono text-[11.5px]", active ? "text-ink-3" : "text-ink-icon")}>{counts[value]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
