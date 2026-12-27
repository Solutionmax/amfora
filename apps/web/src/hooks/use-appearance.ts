"use client";

import { useAppInfo } from "@/contexts/app-info-context";
import { updateConfig } from "@/http/endpoints";
import { accentShades } from "@/lib/accent";

export const APPEARANCE_KEYS = {
  color: "appPrimaryColor",
  font: "appFontFamily",
  radius: "appRadius",
} as const;

/** Applies an appearance value to the document. Same code path for preview and for load. */
export function applyAppearance(key: keyof typeof APPEARANCE_KEYS, value: string) {
  const shades = accentShades(value);
  const vars: Record<keyof typeof APPEARANCE_KEYS, Record<string, string | undefined>> = {
    color: { "--accent-light": shades?.light, "--accent-dark": shades?.dark },
    font: { "--font-body": value, "--font-display-family": value },
    radius: { "--radius": value },
  };
  // A font is written as `var(--font-inter), Inter, ...`, and that variable lives on <body>
  // (app/layout.tsx). A variable that points at another one only resolves on an element that
  // has both, so the font goes on <body>; on <html> it would silently fall back to the default.
  const target = (key === "font" ? document.body : document.documentElement).style;

  // An empty value means "the default": the stylesheet's own value must win again.
  for (const [name, own] of Object.entries(vars[key])) {
    if (own) target.setProperty(name, own);
    else target.removeProperty(name);
  }
}

/**
 * Appearance is stored per installation, not per browser, so a visitor who never logs in
 * still sees the operator's branding. Saving requires admin rights (enforced server side).
 */
export function useAppearance() {
  const { appPrimaryColor, appFontFamily, appRadius, refreshAppInfo } = useAppInfo();

  const save = async (key: keyof typeof APPEARANCE_KEYS, value: string) => {
    applyAppearance(key, value);
    await updateConfig(APPEARANCE_KEYS[key], { value });
    await refreshAppInfo();
  };

  return { color: appPrimaryColor, font: appFontFamily, radius: appRadius, save };
}
