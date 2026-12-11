"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { getDiskSpace, listFiles, listUserShares } from "@/http/endpoints";
import { getStorageUsage, listActivity, type ActivityEvent, type StorageUsage } from "@/http/endpoints/activity";
import { listFolders } from "@/http/endpoints/folders";
import { listUserReverseShares } from "@/http/endpoints/reverse-shares";
import type { ReverseShareWithAlias } from "@/http/endpoints/reverse-shares/types";
import type { Share } from "@/http/endpoints/shares/types";
import type { DiskSpace } from "../types";

/** `withOwnStorage`: also load the user's own use, for people who do not see the whole disk. */
export function useDashboard({ withOwnStorage = false }: { withOwnStorage?: boolean } = {}) {
  const t = useTranslations();
  const [diskSpace, setDiskSpace] = useState<DiskSpace | null>(null);
  const [storageUsage, setStorageUsage] = useState<StorageUsage | null>(null);
  const [fileCount, setFileCount] = useState(0);
  const [folderCount, setFolderCount] = useState(0);
  const [shares, setShares] = useState<Share[]>([]);
  const [receiveLinks, setReceiveLinks] = useState<ReverseShareWithAlias[] | null>(null);
  /** Null when the activity could not be loaded. */
  const [events, setEvents] = useState<ActivityEvent[] | null>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  const loadDashboardData = useCallback(async () => {
    const loadDiskSpace = async () => {
      try {
        setDiskSpace((await getDiskSpace()).data);
      } catch (error) {
        console.warn("Failed to load disk space:", error);
        setDiskSpace(null);
      }
    };

    const loadFilesAndShares = async () => {
      try {
        const [filesRes, foldersRes, sharesRes] = await Promise.all([listFiles(), listFolders(), listUserShares()]);
        setFileCount((filesRes.data.files || []).length);
        setFolderCount((foldersRes.data.folders || []).length);
        setShares(sharesRes.data.shares || []);
        setLoadError(null);
      } catch (error) {
        console.error("Dashboard load failed:", error);
        setLoadError(t("dashboard.loadError"));
      }
    };

    const loadReceiveLinks = async () => {
      try {
        setReceiveLinks((await listUserReverseShares()).data.reverseShares || []);
      } catch (error) {
        console.warn("Failed to load receive links:", error);
        setReceiveLinks(null);
      }
    };

    const loadActivity = async () => {
      try {
        setEvents((await listActivity()).events);
      } catch (error) {
        // Today says it could not load; the rest of the page stays.
        console.warn("Failed to load activity:", error);
        setEvents(null);
      }
    };

    const loadStorageUsage = async () => {
      if (!withOwnStorage) return;
      try {
        setStorageUsage(await getStorageUsage());
      } catch (error) {
        // The disk figure stays in its place when this fails.
        console.warn("Failed to load storage usage:", error);
        setStorageUsage(null);
      }
    };

    await Promise.all([loadDiskSpace(), loadFilesAndShares(), loadReceiveLinks(), loadActivity(), loadStorageUsage()]);
    setIsLoading(false);
  }, [t, withOwnStorage]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  return {
    isLoading,
    loadError,
    diskSpace,
    storageUsage,
    fileCount,
    folderCount,
    shares,
    receiveLinks,
    events,
    upload: {
      isOpen: isUploadModalOpen,
      open: () => setIsUploadModalOpen(true),
      close: () => setIsUploadModalOpen(false),
    },
    loadDashboardData,
  };
}
