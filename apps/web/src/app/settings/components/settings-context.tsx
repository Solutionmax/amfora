"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";

import { useAppInfo } from "@/contexts/app-info-context";
import { useShareContext } from "@/contexts/share-context";
import { refreshPublicConfigs, useAdminConfigs } from "@/hooks/use-secure-configs";
import { bulkUpdateConfigs } from "@/http/endpoints";
import { writeThenRefresh } from "@/lib/block-save";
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
    (updates: { key: string; value: string }[]) =>
      // The save worked once the write is in, so a refresh that fails afterwards is no reason for
      // "Not saved". The notification switches on shares read the public list.
      writeThenRefresh(
        () => bulkUpdateConfigs(updates),
        [
          reload,
          ...(updates.some((update) => update.key.startsWith("smtp")) ? [refreshShareContext] : []),
          refreshAppInfo,
          refreshPublicConfigs,
        ],
        (refreshError) => console.error("Could not refresh after saving the settings:", refreshError)
      ),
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
