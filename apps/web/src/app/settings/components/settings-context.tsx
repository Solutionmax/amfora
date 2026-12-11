"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";

import { useAppInfo } from "@/contexts/app-info-context";
import { useShareContext } from "@/contexts/share-context";
import { refreshPublicConfigs, useAdminConfigs } from "@/hooks/use-secure-configs";
import { bulkUpdateConfigs } from "@/http/endpoints";
import type { Config, ConfigType } from "../types";

interface SettingsArea {
  configs: Config[];
  /** Stored values by key. */
  values: Record<string, string>;
  isLoading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  /** Writes the changed keys, then reads everything that depends on them again. */
  save: (updates: { key: string; value: string }[]) => Promise<void>;
}

const SettingsAreaContext = createContext<SettingsArea | null>(null);

/** Loads the settings once for the whole settings area, so moving between parts costs no new request. */
export function SettingsAreaProvider({ children }: { children: ReactNode }) {
  const { configs: list, isLoading, error, reload } = useAdminConfigs();
  const { refreshAppInfo } = useAppInfo();
  const { refreshShareContext } = useShareContext();

  const configs = useMemo<Config[]>(
    () => list.map((config) => ({ ...config, type: (config.type as ConfigType) || "text" })),
    [list]
  );
  const values = useMemo(() => Object.fromEntries(configs.map((config) => [config.key, config.value])), [configs]);

  const save = useCallback(
    async (updates: { key: string; value: string }[]) => {
      await bulkUpdateConfigs(updates);
      await reload();
      if (updates.some((update) => update.key.startsWith("smtp"))) await refreshShareContext();
      await refreshAppInfo();
      // The notification switches on shares read the public list. The save worked, so a failing
      // refresh is no reason for an error.
      await refreshPublicConfigs().catch((refreshError) =>
        console.error("Could not refresh the public settings:", refreshError)
      );
    },
    [reload, refreshAppInfo, refreshShareContext]
  );

  const value = useMemo(
    () => ({ configs, values, isLoading: isLoading && configs.length === 0, error, reload, save }),
    [configs, values, isLoading, error, reload, save]
  );

  return <SettingsAreaContext.Provider value={value}>{children}</SettingsAreaContext.Provider>;
}

export function useSettingsArea(): SettingsArea {
  const area = useContext(SettingsAreaContext);
  if (!area) throw new Error("useSettingsArea is used outside the settings area");
  return area;
}
