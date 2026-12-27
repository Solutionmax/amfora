"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { useEnhancedFileManager } from "@/hooks/use-enhanced-file-manager";
import { listFiles } from "@/http/endpoints";
import { listFolders } from "@/http/endpoints/folders";
import { filesAddress, findFolder, folderPath } from "../lib/folder-address";

const newestFirst = <T extends { createdAt: string }>(items: T[]): T[] =>
  [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

export function useFileBrowser() {
  const t = useTranslations();
  const searchParams = useSearchParams();

  const [allFiles, setAllFiles] = useState<any[]>([]);
  const [allFolders, setAllFolders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [clearSelectionCallback, setClearSelectionCallbackState] = useState<(() => void) | undefined>();
  const [dataLoaded, setDataLoaded] = useState(false);

  // The address decides which folder is shown. Everything below follows from it, so a click, Back,
  // Forward, a reload and a link to a folder all end in the same place.
  const folderInAddress = searchParams.get("folder");
  const currentFolderId = useMemo(
    () => findFolder(folderInAddress, allFolders)?.id ?? null,
    [folderInAddress, allFolders]
  );
  const currentPath = useMemo(() => folderPath(currentFolderId, allFolders), [currentFolderId, allFolders]);
  const files = useMemo(
    () => newestFirst(allFiles.filter((file) => (file.folderId || null) === currentFolderId)),
    [allFiles, currentFolderId]
  );
  const folders = useMemo(
    () => newestFirst(allFolders.filter((folder) => (folder.parentId || null) === currentFolderId)),
    [allFolders, currentFolderId]
  );

  const setClearSelectionCallback = useCallback((callback: () => void) => {
    setClearSelectionCallbackState(() => callback);
  }, []);

  const navigateToFolder = useCallback(
    (folderId?: string) => {
      window.history.pushState({}, "", filesAddress(searchParams.toString(), folderId ?? null));
    },
    [searchParams]
  );

  const navigateToRoot = useCallback(() => {
    navigateToFolder();
  }, [navigateToFolder]);

  const lastLoad = useRef(0);
  const loadFiles = useCallback(async () => {
    // An answer that comes after a newer question is old.
    const load = ++lastLoad.current;
    const isOld = () => load !== lastLoad.current;
    try {
      setIsLoading(true);
      setLoadError(null);

      const [filesResponse, foldersResponse] = await Promise.all([listFiles(), listFolders()]);
      if (isOld()) return;

      setAllFiles(filesResponse.data.files || []);
      setAllFolders(foldersResponse.data.folders || []);
      setDataLoaded(true);
    } catch {
      if (!isOld()) setLoadError(t("files.loadError"));
    } finally {
      if (!isOld()) setIsLoading(false);
    }
  }, [t]);

  const handleImmediateUpdate = useCallback(
    (itemId: string, itemType: "file" | "folder", newParentId: string | null) => {
      // Use requestAnimationFrame for smoother updates
      requestAnimationFrame(() => {
        // Check if this is a delete operation
        const isDelete = newParentId === ("__DELETE__" as any);

        if (itemType === "file") {
          setAllFiles((prevAllFiles) => {
            if (isDelete) {
              return prevAllFiles.filter((file) => file.id !== itemId);
            }
            return prevAllFiles.map((file) => (file.id === itemId ? { ...file, folderId: newParentId } : file));
          });
        } else if (itemType === "folder") {
          setAllFolders((prevAllFolders) => {
            if (isDelete) {
              return prevAllFolders.filter((folder) => folder.id !== itemId);
            }
            return prevAllFolders.map((folder) =>
              folder.id === itemId ? { ...folder, parentId: newParentId } : folder
            );
          });
        }
      });
    },
    []
  );

  const fileManager = useEnhancedFileManager(
    loadFiles,
    clearSelectionCallback,
    handleImmediateUpdate,
    allFiles,
    allFolders
  );

  const getImmediateChildFoldersWithMatches = useCallback(() => {
    if (!searchQuery) return [];

    const matchingItems = new Set<string>();

    allFiles
      .filter((file: any) => file.name.toLowerCase().includes(searchQuery.toLowerCase()))
      .forEach((file: any) => {
        if (file.folderId) {
          let currentId = file.folderId;
          while (currentId) {
            const folder = allFolders.find((f: any) => f.id === currentId);
            if (folder) {
              if ((folder.parentId || null) === currentFolderId) {
                matchingItems.add(folder.id);
                break;
              }
              currentId = folder.parentId;
            } else {
              break;
            }
          }
        }
      });

    allFolders
      .filter((folder: any) => folder.name.toLowerCase().includes(searchQuery.toLowerCase()))
      .forEach((folder: any) => {
        let currentId = folder.id;
        while (currentId) {
          const folderInPath = allFolders.find((f: any) => f.id === currentId);
          if (folderInPath) {
            if ((folderInPath.parentId || null) === currentFolderId) {
              matchingItems.add(folderInPath.id);
              break;
            }
            currentId = folderInPath.parentId;
          } else {
            break;
          }
        }
      });

    return newestFirst(allFolders.filter((folder: any) => matchingItems.has(folder.id)));
  }, [searchQuery, allFiles, allFolders, currentFolderId]);

  const filteredFiles = searchQuery
    ? files.filter((file: any) => file.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : files;

  const filteredFolders = searchQuery ? getImmediateChildFoldersWithMatches() : folders;

  // On arrival and on every change of folder, so the list never shows an old state.
  useEffect(() => {
    void loadFiles();
  }, [loadFiles, folderInAddress]);

  // The folder of the address was deleted, or the address never was one: say so and go to My Files.
  const isFolderGone = dataLoaded && !!folderInAddress && !currentFolderId;
  useEffect(() => {
    if (!isFolderGone) return;
    toast.error(t("files.errors.folderGone"), { id: "folder-gone" });
    window.history.replaceState({}, "", filesAddress(window.location.search, null));
  }, [isFolderGone, t]);

  return {
    isLoading,
    hasLoaded: dataLoaded,
    loadError,
    currentPath,
    searchQuery,

    navigateToFolder,
    navigateToRoot,

    modals: {
      isUploadModalOpen,
      onOpenUploadModal: () => setIsUploadModalOpen(true),
      onCloseUploadModal: () => setIsUploadModalOpen(false),
    },

    fileManager: {
      ...fileManager,
      setClearSelectionCallback,
    } as typeof fileManager & { setClearSelectionCallback: typeof setClearSelectionCallback },

    filteredFiles,
    filteredFolders,

    handleSearch: setSearchQuery,
    loadFiles,
    handleImmediateUpdate,

    allFiles,
    allFolders,
  };
}
