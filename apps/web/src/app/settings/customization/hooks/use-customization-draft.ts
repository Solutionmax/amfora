"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useSettingsArea } from "@/app/settings/components/settings-context";
import { normalizePublicTheme } from "@/components/brand/public-theme";
import type { LeaveChange } from "@/components/ui/leave-dialog";
import { useAppInfo } from "@/contexts/app-info-context";
import { applyAppearance } from "@/hooks/use-appearance";
import { useBlockOutcomes } from "@/hooks/use-block-outcomes";
import { blockState, changeSides, isNoAnswer } from "@/lib/block-save";
import {
  changedConfigs,
  changedFields,
  draftProblems,
  isHexColor,
  pxToRem,
  rebaseDraft,
  remToPx,
  tidyDraft,
  type BrandDraft,
} from "../lib/draft";
import { fontName, normalizeFont } from "../lib/fonts";

/** The whole draft saves as one block, with its line under the preview. */
const BLOCK = "customization";

/** Put the stored colour, radius and font back on the page (after a discard, or when leaving). */
function applyStored(stored: BrandDraft) {
  applyAppearance("color", stored.color);
  applyAppearance("radius", pxToRem(stored.radiusPx));
  applyAppearance("font", stored.font);
}

/**
 * The customization form: one draft for every text and choice field, previewed live, written with
 * the Save under the preview, which shows exactly what is saved. Uploads and the brand pack still
 * save at once.
 */
export function useCustomizationDraft() {
  const t = useTranslations();
  const info = useAppInfo();
  const area = useSettingsArea();
  const { outcomes, set: setOutcome, touch, run } = useBlockOutcomes();
  const storedFooter = area.values.appMailFooter ?? "";
  const hasBrandpack = !!info.brandpack;

  const stored = useMemo<BrandDraft>(
    () => ({
      name: info.appName,
      description: info.appDescription,
      color: info.appPrimaryColor,
      radiusPx: info.appRadius ? remToPx(info.appRadius) : remToPx(""),
      font: normalizeFont(info.appFontFamily),
      theme: info.appPublicTheme,
      showCredit: !info.appHideCredit,
      css: info.appCustomCss,
      mailFooter: storedFooter,
    }),
    [
      info.appName,
      info.appDescription,
      info.appPrimaryColor,
      info.appRadius,
      info.appFontFamily,
      info.appPublicTheme,
      info.appHideCredit,
      info.appCustomCss,
      storedFooter,
    ]
  );

  const [draft, setDraft] = useState<BrandDraft>(stored);
  const [problems, setProblems] = useState<ReturnType<typeof draftProblems>>({});
  const previous = useRef(stored);
  const sent = useRef<Partial<BrandDraft>>({});

  // A refresh (after an upload, say) must not wipe what is being edited.
  useEffect(() => {
    const sentNow = sent.current;
    const before = previous.current;
    setDraft((current) => rebaseDraft(before, stored, current, sentNow));
    previous.current = stored;
  }, [stored]);

  // Leaving with unsaved colours: the rest of the app goes back to the stored look.
  useEffect(() => () => applyStored(previous.current), []);

  const update = useCallback(
    <K extends keyof BrandDraft>(field: K, value: BrandDraft[K]) => {
      setDraft((current) => ({ ...current, [field]: value }));
      setProblems((current) => {
        if (!(field in current)) return current;
        const rest = { ...current };
        delete rest[field as keyof typeof current];
        return rest;
      });
      touch(BLOCK);
      if (field === "color" && isHexColor(value as string)) applyAppearance("color", (value as string).toLowerCase());
      if (field === "radiusPx") applyAppearance("radius", pxToRem(value as number));
      if (field === "font") applyAppearance("font", value as string);
    },
    [touch]
  );

  const changed = changedFields(stored, draft);
  const outcome = outcomes[BLOCK];

  const discard = () => {
    if (outcome?.kind === "saving") return;
    setDraft(stored);
    setProblems({});
    setOutcome(BLOCK, null);
    applyStored(stored);
  };

  const save = async (): Promise<boolean> => {
    if (changed.length === 0) return true;
    if (outcome?.kind === "saving") return false;
    const found = draftProblems(draft);
    if (Object.keys(found).length > 0) {
      setProblems(found);
      setOutcome(BLOCK, { kind: "invalid" });
      return false;
    }

    // Saved as stored (trimmed, lower case), so the draft matches the stored values afterwards.
    const tidy = tidyDraft(draft);
    setDraft(tidy);
    const writes = changedConfigs(stored, tidy, hasBrandpack ? [] : ["css", "showCredit"]);
    if (writes.length === 0) {
      setOutcome(BLOCK, null);
      return true;
    }
    sent.current = tidy;
    // One request for every field, like the settings: the server writes all of them or none.
    return run(
      BLOCK,
      () => area.save(writes),
      (error) => (isNoAnswer(error) ? t("ui.blockSave.noAnswer") : t("ui.blockSave.refused"))
    );
  };

  const label: Record<keyof BrandDraft, string> = {
    name: t("customization.v2.brand.name"),
    description: t("customization.calm.tagline"),
    color: t("customization.calm.accent"),
    radiusPx: t("customization.v2.appearance.radius"),
    font: t("customization.v2.appearance.font"),
    theme: t("customization.v2.theme.title"),
    showCredit: t("customization.v2.pack.credit"),
    css: t("customization.v2.pack.css"),
    mailFooter: t("admin.customization.emails.footer"),
  };
  const shown = (field: keyof BrandDraft, source: BrandDraft): string | null => {
    switch (field) {
      case "radiusPx":
        return `${source.radiusPx} px`;
      case "font":
        return source.font ? fontName(source.font) : t("customization.v2.appearance.fontDefault");
      case "theme":
        return t(`customization.v2.theme.${normalizePublicTheme(source.theme)}`);
      case "showCredit":
        return source.showCredit ? t("ui.leave.on") : t("ui.leave.off");
      case "css":
        return null;
      default:
        return source[field];
    }
  };
  const leaveChanges: LeaveChange[] = changed.map((field) => ({
    key: field,
    label: label[field],
    ...changeSides(shown(field, stored), shown(field, draft)),
  }));

  return {
    draft,
    update,
    problems,
    changes: changed.length,
    state: blockState(outcome, changed.length),
    reason: outcome?.kind === "error" ? outcome.reason : undefined,
    save,
    discard,
    hasBrandpack,
    leaveChanges,
  };
}

export type CustomizationDraft = ReturnType<typeof useCustomizationDraft>;
