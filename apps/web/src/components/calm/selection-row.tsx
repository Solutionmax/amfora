"use client";

import type { ReactNode } from "react";
import { IconX, type Icon } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

export interface SelectionAction {
  key: string;
  icon: Icon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

/**
 * The quiet row that takes the place of the column labels while something is ticked:
 * the box for all, how many, a quiet figure, the actions, and a cross to clear.
 */
export function SelectionRow({
  count,
  total,
  meta,
  actions,
  onToggleAll,
  onClear,
}: {
  count: number;
  total: number;
  /** A quiet figure after the count, for example the size of what is ticked. */
  meta?: ReactNode;
  actions: SelectionAction[];
  onToggleAll: (checked: boolean) => void;
  onClear: () => void;
}) {
  const t = useTranslations("files.calm");
  const table = useTranslations("filesTable");
  const all = count === total && total > 0;

  return (
    <div
      role="region"
      aria-label={t("selectionActions")}
      className="-mx-3 mb-1 flex min-h-[42px] flex-wrap items-center gap-0.5 rounded-[10px] bg-surface-2 py-1 pl-3 pr-1.5"
    >
      <Checkbox
        checked={all ? true : "indeterminate"}
        onCheckedChange={(checked) => onToggleAll(checked === true)}
        aria-label={table("selectAll")}
        className="mr-[18px]"
      />
      <span className="text-[13.5px] font-semibold" aria-live="polite">
        {t("selected", { count })}
      </span>
      {meta && <span className="ml-2.5 text-[13px] tabular-nums text-ink-3 max-sm:hidden">{meta}</span>}
      <span className="flex-1" />
      {actions.map(({ key, icon: ActionIcon, label, onClick, disabled }) => (
        <Button
          key={key}
          variant="ghost"
          size="sm"
          onClick={onClick}
          disabled={disabled}
          aria-label={label}
          className="px-2 text-ink-2 hover:bg-surface"
        >
          <ActionIcon />
          <span className="max-md:sr-only">{label}</span>
        </Button>
      ))}
      <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-line-2" />
      <Button
        variant="ghost"
        size="icon"
        onClick={onClear}
        aria-label={t("clearSelection")}
        className="hover:bg-surface"
      >
        <IconX />
      </Button>
    </div>
  );
}
