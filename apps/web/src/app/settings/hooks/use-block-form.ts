"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";

import type { LeaveChange } from "@/components/ui/leave-dialog";
import { useBlockOutcomes } from "@/hooks/use-block-outcomes";
import { blockWrites, changedKeys, changeSides, isNoAnswer, rebaseValues } from "@/lib/block-save";
import { lifetimeSettingsProblem } from "@/lib/link-lifetime";
import { useSettingsArea } from "../components/settings-context";
import { settingValueText } from "../components/settings-input";
import {
  fieldTitle,
  MINUTES_FIELDS,
  minutesToSeconds,
  READ_ONLY_FIELDS,
  secondsToMinutes,
  type SettingsBlock,
  type SettingsRow,
} from "../constants";
import { settingProblem } from "../setting-problem";
import type { Config, GroupFormData } from "../types";

/** How long a field shows that it was just saved or put back. */
const FLASH_MS = 900;

const PREFIX = "configs.";
const field = (key: string) => `configs.${key}` as const;
const keysOf = (rows: readonly SettingsRow[]) => rows.flatMap((row) => (typeof row === "string" ? [row] : [...row]));
/** The keys of a block that can change; a read only key is never sent. */
const writableKeys = (block: SettingsBlock) => keysOf(block.rows).filter((key) => !READ_ONLY_FIELDS.includes(key));

/** What the form shows for a stored value: seconds become minutes. */
const shown = (key: string, stored: string | undefined) =>
  MINUTES_FIELDS.includes(key) ? secondsToMinutes(stored ?? "") : (stored ?? "");
/** What is stored for a value in the form. */
const stored = (key: string, value: string) => (MINUTES_FIELDS.includes(key) ? minutesToSeconds(value) : value);

/** Why a save of a settings block failed, for the line under it. */
function failureReason(error: unknown, t: ReturnType<typeof useTranslations>): string {
  if (isNoAnswer(error)) return t("ui.blockSave.noAnswer");
  const message = (error as { response?: { data?: { error?: string } } }).response?.data?.error ?? "";
  if (/password authentication|authentication provider/i.test(message)) {
    return t("settings.errors.passwordAuthRequiresProvider");
  }
  return t("ui.blockSave.refused");
}

export type Flash = { keys: readonly string[]; kind: "ok" | "back" };

/**
 * The form of one settings part where every block saves on its own: what changed per block, saving
 * and putting back one block, and what the leaving dialog lists. Saving a block sends only its own
 * keys, so an unsaved edit in another block stays where it is.
 */
export function useBlockForm(blocks: readonly SettingsBlock[], byKey: ReadonlyMap<string, Config>) {
  const t = useTranslations();
  const area = useSettingsArea();
  const { outcomes, set: setOutcome, touch, run } = useBlockOutcomes();
  const [flash, setFlash] = useState<Flash | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const keys = useMemo(() => blocks.flatMap((block) => keysOf(block.rows)), [blocks]);
  const initial = useMemo(
    () => Object.fromEntries(keys.map((key) => [key, shown(key, area.values[key])])),
    [keys, area.values]
  );
  const blockOf = useMemo(
    () => new Map(blocks.flatMap((block) => keysOf(block.rows).map((key) => [key, block.id] as const))),
    [blocks]
  );

  const form = useForm<GroupFormData>({ defaultValues: { configs: initial } });
  const valuesNow = useCallback(
    (): Record<string, string> =>
      Object.fromEntries(
        Object.entries(form.getValues("configs") ?? {}).map(([key, value]) => [key, String(value ?? "")])
      ),
    [form]
  );

  // New stored values (after a block was saved, or on first load): take them in every field that
  // nobody is editing, keep what is typed in the others.
  // What the last saves wrote, as the form showed it: a field that still shows it takes the value
  // the server stored, even when that differs a little (trimmed, say).
  const initialKey = JSON.stringify(initial);
  const previous = useRef(initial);
  const sent = useRef<Record<string, string>>({});
  useEffect(() => {
    const next = JSON.parse(initialKey) as Record<string, string>;
    form.reset({ configs: rebaseValues(previous.current, next, valuesNow(), sent.current) }, { keepErrors: true });
    sent.current = Object.fromEntries(
      Object.entries(sent.current).filter(([key]) => (next[key] ?? "") === (previous.current[key] ?? ""))
    );
    previous.current = next;
  }, [form, initialKey, valuesNow]);

  // An edit in a block: its line counts again and an old problem in it is gone.
  useEffect(() => {
    const subscription = form.watch((_values, { name }) => {
      const block = name?.startsWith(PREFIX) ? blockOf.get(name.slice(PREFIX.length)) : undefined;
      if (!block) return;
      touch(block);
      const own = blocks.find((candidate) => candidate.id === block);
      const withError = (own ? keysOf(own.rows) : []).filter((key) => form.getFieldState(field(key)).error);
      if (withError.length > 0) form.clearErrors(withError.map(field));
    });
    return () => subscription.unsubscribe();
  }, [form, blockOf, blocks, touch]);

  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const showFlash = (flashKeys: readonly string[], kind: Flash["kind"]) => {
    if (flashKeys.length === 0) return;
    clearTimeout(flashTimer.current);
    setFlash({ keys: flashKeys, kind });
    flashTimer.current = setTimeout(() => setFlash(null), FLASH_MS);
  };

  const values = form.watch("configs");
  const current = Object.fromEntries(Object.entries(values ?? {}).map(([key, value]) => [key, String(value ?? "")]));
  const changes = new Map(blocks.map((block) => [block.id, changedKeys(writableKeys(block), current, initial)]));

  /** A value the server would refuse anyway: marked under its field, nothing is sent. */
  const problemIn = (blockKeys: readonly string[], now: Record<string, string>) => {
    const wrong = changedKeys(blockKeys, now, initial).filter((key) => {
      const config = byKey.get(key);
      const problem = config && settingProblem(config, now[key] ?? "");
      if (problem) form.setError(field(key), { message: t(`settings.errors.${problem.key}`, problem.values) });
      return !!problem;
    });
    if (wrong.length > 0) {
      form.setFocus(field(wrong[0]));
      return true;
    }
    if (!blockKeys.includes("shareDefaultExpiryDays") && !blockKeys.includes("shareMaxExpiryDays")) return false;
    const problem = lifetimeSettingsProblem(
      Number(now.shareDefaultExpiryDays ?? 0),
      Number(now.shareMaxExpiryDays ?? 0)
    );
    if (!problem) return false;
    form.setError("configs.shareDefaultExpiryDays", {
      message: t(`settings.errors.${problem}`, { days: Number(now.shareMaxExpiryDays) }),
    });
    form.setFocus("configs.shareDefaultExpiryDays");
    return true;
  };

  const save = async (blockId: string): Promise<boolean> => {
    const block = blocks.find((candidate) => candidate.id === blockId);
    if (!block || outcomes[blockId]?.kind === "saving") return false;
    const blockKeys = writableKeys(block);
    if (changedKeys(blockKeys, valuesNow(), initial).length === 0) return true;
    if (problemIn(blockKeys, valuesNow())) {
      setOutcome(blockId, { kind: "invalid" });
      return false;
    }

    // A value the server stores rounded (minutes as whole seconds) shows as it will be stored.
    const before = valuesNow();
    blockKeys.forEach((key) => {
      const rounded = shown(key, stored(key, before[key] ?? ""));
      if (rounded !== (before[key] ?? "")) form.setValue(field(key), rounded);
    });

    const shownNow = valuesNow();
    const writes = blockWrites(blockKeys, shownNow, area.values, stored);
    if (writes.length === 0) {
      setOutcome(blockId, null);
      return true;
    }
    // A failed save stores nothing, so its entries never apply (the rebase needs a changed value).
    sent.current = {
      ...sent.current,
      ...Object.fromEntries(writes.map((write) => [write.key, shownNow[write.key] ?? ""])),
    };
    const saved = await run(
      blockId,
      () => area.save(writes),
      (error) => failureReason(error, t)
    );
    if (saved)
      showFlash(
        writes.map((write) => write.key),
        "ok"
      );
    return saved;
  };

  const discard = (blockId: string) => {
    const block = blocks.find((candidate) => candidate.id === blockId);
    if (!block || outcomes[blockId]?.kind === "saving") return;
    const back = changedKeys(writableKeys(block), valuesNow(), initial);
    back.forEach((key) => form.setValue(field(key), initial[key] ?? ""));
    form.clearErrors(keysOf(block.rows).map(field));
    setOutcome(blockId, null);
    showFlash(back, "back");
  };

  const dirtyBlocks = blocks.filter((block) => (changes.get(block.id) ?? []).length > 0);

  /** Every changed block in turn; true when all were saved. */
  const saveAll = async () => {
    let allSaved = true;
    for (const block of dirtyBlocks) allSaved = (await save(block.id)) && allSaved;
    return allSaved;
  };

  const discardAll = () => dirtyBlocks.forEach((block) => discard(block.id));

  const leaveChanges: LeaveChange[] = dirtyBlocks.flatMap((block) =>
    (changes.get(block.id) ?? []).map((key) => {
      const config = byKey.get(key);
      const sides = config
        ? changeSides(settingValueText(t, config, initial[key] ?? ""), settingValueText(t, config, current[key] ?? ""))
        : {};
      return { key, label: fieldTitle(t, key), ...sides };
    })
  );

  return { form, outcomes, changes, flash, save, discard, saveAll, discardAll, leaveChanges };
}
