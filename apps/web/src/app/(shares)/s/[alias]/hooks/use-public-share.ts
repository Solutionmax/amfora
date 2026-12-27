"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { isScanBlocked } from "@/components/files/scan-status";
import { getShareByAlias } from "@/http/endpoints/index";
import type { VisitorShare } from "@/http/endpoints/shares/types";
import { getCachedDownloadUrl } from "@/lib/download-url-cache";
import { shownFolderOf } from "@/lib/share-browse";
import { downloadItemsOf, folderEntries, leaveOut, pickedEntries } from "@/utils/zip-entries";

const createSlug = (name: string): string => {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

const createFolderPathSlug = (allFolders: any[], folderId: string): string => {
  const path: string[] = [];
  let currentId: string | null = folderId;

  while (currentId) {
    const folder = allFolders.find((f) => f.id === currentId);
    if (folder) {
      const slug = createSlug(folder.name);
      path.unshift(slug || folder.id);
      currentId = folder.parentId;
    } else {
      break;
    }
  }

  return path.join("/");
};

const findFolderByPathSlug = (folders: any[], pathSlug: string): any | null => {
  const pathParts = pathSlug.split("/");
  let currentFolders = folders.filter((f) => !f.parentId);
  let currentFolder: any = null;

  for (const slugPart of pathParts) {
    currentFolder = currentFolders.find((folder) => {
      const slug = createSlug(folder.name);
      return slug === slugPart || folder.id === slugPart;
    });

    if (!currentFolder) return null;
    currentFolders = folders.filter((f) => f.parentId === currentFolder.id);
  }

  return currentFolder;
};

interface ShareBrowseState {
  folders: any[];
  files: any[];
  path: any[];
  isLoading: boolean;
  error: string | null;
}

export function usePublicShare() {
  const t = useTranslations();
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const alias = params?.alias as string;
  const [share, setShare] = useState<VisitorShare | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isPasswordError, setIsPasswordError] = useState(false);
  const [reason, setReason] = useState<"missing" | "expired" | "maxViews" | "groupSignIn" | "groupMember">("missing");
  const [groupName, setGroupName] = useState("");

  const [browseState, setBrowseState] = useState<ShareBrowseState>({
    folders: [],
    files: [],
    path: [],
    isLoading: true,
    error: null,
  });
  const urlFolderSlug = searchParams.get("folder") || null;
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const getFolderIdFromPathSlug = useCallback((pathSlug: string | null, folders: any[]): string | null => {
    if (!pathSlug) return null;
    const folder = findFolderByPathSlug(folders, pathSlug);
    return folder ? folder.id : null;
  }, []);

  const getFolderPathSlugFromId = useCallback((folderId: string | null, folders: any[]): string | null => {
    if (!folderId) return null;
    return createFolderPathSlug(folders, folderId);
  }, []);

  const loadShare = useCallback(
    async (sharePassword?: string) => {
      if (!alias) return;

      const handleShareError = (error: any) => {
        if (error.response?.data?.error === "Password required") {
          setIsPasswordModalOpen(true);
          setShare(null);
        } else if (error.response?.data?.error === "Invalid password") {
          setIsPasswordError(true);
        } else if (error.response?.data?.code === "GROUP_SIGN_IN_REQUIRED") {
          setReason("groupSignIn");
          setShare(null);
        } else if (error.response?.data?.code === "GROUP_NOT_MEMBER") {
          setReason("groupMember");
          setGroupName(String(error.response.data.group?.name ?? ""));
          setShare(null);
        } else {
          const message = String(error.response?.data?.error || "");
          setReason(/expired/i.test(message) ? "expired" : /maximum views/i.test(message) ? "maxViews" : "missing");
          // A share that is gone is a page state, not an error toast.
          if (!error.response) toast.error(t("share.errors.loadFailed"));
        }
      };

      try {
        setIsLoading(true);
        const response = await getShareByAlias(alias, sharePassword ? { password: sharePassword } : undefined);

        setShare(response.data.share);
        setIsPasswordModalOpen(false);
        setIsPasswordError(false);
      } catch (error: any) {
        handleShareError(error);
      } finally {
        setIsLoading(false);
      }
    },
    [alias, t]
  );

  const loadFolderContents = useCallback(
    (folderId: string | null) => {
      try {
        setBrowseState((prev) => ({ ...prev, isLoading: true, error: null }));

        if (!share) {
          setBrowseState((prev) => ({
            ...prev,
            isLoading: false,
            error: "No share data available",
          }));
          return;
        }

        const allFiles = share.files || [];
        const allFolders = share.folders || [];

        const shareFolderIds = new Set(allFolders.map((f) => f.id));

        const folders = allFolders.filter((folder: any) => {
          if (folderId === null) {
            return !folder.parentId || !shareFolderIds.has(folder.parentId);
          } else {
            return folder.parentId === folderId;
          }
        });
        const files = allFiles.filter((file: any) => shownFolderOf(file.folderId, shareFolderIds) === folderId);

        const path = [];
        if (folderId) {
          let currentId = folderId;
          while (currentId) {
            const folder = allFolders.find((f: any) => f.id === currentId);
            if (folder) {
              path.unshift(folder);
              currentId = (folder as any).parentId;
            } else {
              break;
            }
          }
        }

        setBrowseState({
          folders,
          files,
          path,
          isLoading: false,
          error: null,
        });
      } catch (error: any) {
        console.error("Error loading folder contents:", error);
        setBrowseState((prev) => ({
          ...prev,
          isLoading: false,
          error: "Failed to load folder contents",
        }));
      }
    },
    [share]
  );

  const navigateToFolder = useCallback(
    (folderId?: string) => {
      const targetFolderId = folderId || null;
      setCurrentFolderId(targetFolderId);
      loadFolderContents(targetFolderId);

      const params = new URLSearchParams(searchParams);
      if (targetFolderId && share?.folders) {
        const folderPathSlug = getFolderPathSlugFromId(targetFolderId, share.folders);
        if (folderPathSlug) {
          params.set("folder", folderPathSlug);
        } else {
          params.delete("folder");
        }
      } else {
        params.delete("folder");
      }
      router.push(`/s/${alias}?${params.toString()}`);
    },
    [loadFolderContents, searchParams, router, alias, share?.folders, getFolderPathSlugFromId]
  );

  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query);
  }, []);

  const handlePasswordSubmit = async () => {
    await loadShare(password);
  };

  const addressOf = (file: { objectName: string }) =>
    getCachedDownloadUrl(file.objectName, password ? { headers: { "x-share-password": password } } : undefined);

  const handleFolderDownload = async (folderId: string, folderName: string) => {
    try {
      if (!share) {
        throw new Error("Share data not available");
      }

      // Files the page itself leaves out because the virus scan blocks them are counted too
      const everything = folderEntries(share.files ?? [], share.folders ?? [], folderId);
      const { entries, leftOut: blockedCount } = leaveOut(everything, isScanBlocked);

      if (!entries.some((entry) => entry.file)) {
        toast.error(
          blockedCount > 0
            ? t("share.messages.filesLeftOut", { count: blockedCount })
            : t("shareManager.noFilesToDownload")
        );
        return;
      }

      const loadingToast = toast.loading(t("shareManager.creatingZip"));

      try {
        // Get presigned URLs for all files with their relative paths
        // A file the virus scan blocks answers 423: it is left out and the rest still comes.
        const results = await Promise.all(
          entries.map(async (entry) => {
            try {
              return (await downloadItemsOf([entry], addressOf))[0];
            } catch (error: any) {
              if (error?.response?.status === 423) return null;
              throw error;
            }
          })
        );
        const downloadItems = results.filter((item) => item !== null);
        const leftOut = results.length - downloadItems.length + blockedCount;
        if (!downloadItems.some((item) => item.url)) {
          toast.dismiss(loadingToast);
          toast.error(
            leftOut > 0 ? t("share.messages.filesLeftOut", { count: leftOut }) : t("shareManager.noFilesToDownload")
          );
          return;
        }

        // Create ZIP with all files
        const { downloadFilesAsZip } = await import("@/utils/zip-download");
        const zipName = `${folderName}.zip`;
        await downloadFilesAsZip(downloadItems, zipName);

        toast.dismiss(loadingToast);
        toast.success(t("shareManager.zipDownloadSuccess"));
        if (leftOut > 0) toast.warning(t("share.messages.filesLeftOut", { count: leftOut }));
      } catch (error) {
        toast.dismiss(loadingToast);
        toast.error(t("shareManager.zipDownloadError"));
        throw error;
      }
    } catch (error) {
      console.error("Error downloading folder:", error);
      throw error;
    }
  };

  const handleDownload = async (objectName: string, fileName: string) => {
    try {
      if (objectName.startsWith("folder:")) {
        const folderId = objectName.replace("folder:", "");
        await handleFolderDownload(folderId, fileName);
        return;
      }

      const loadingToast = toast.loading(t("share.messages.downloadStarted"));

      const url = await getCachedDownloadUrl(
        objectName,
        password ? { headers: { "x-share-password": password } } : undefined
      );

      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.dismiss(loadingToast);
      toast.success(t("shareManager.downloadSuccess"));
    } catch (error) {
      console.error("Error downloading file:", error);
      toast.error(t("share.errors.downloadFailed"));
    }
  };

  const handleBulkDownload = async () => {
    const totalFiles = share?.files?.length || 0;
    const totalFolders = share?.folders?.length || 0;

    if (totalFiles === 0 && totalFolders === 0) {
      toast.error(t("shareManager.noFilesToDownload"));
      return;
    }

    if (!share) {
      toast.error(t("share.errors.loadFailed"));
      return;
    }

    try {
      const loadingToast = toast.loading(t("shareManager.creatingZip"));

      try {
        const files = share.files ?? [];
        const folders = share.folders ?? [];
        const { entries, leftOut } = leaveOut(pickedEntries({ files, folders }, files, folders), isScanBlocked);

        if (!entries.some((entry) => entry.file)) {
          toast.dismiss(loadingToast);
          toast.error(
            leftOut > 0 ? t("share.messages.filesLeftOut", { count: leftOut }) : t("shareManager.noFilesToDownload")
          );
          return;
        }

        const downloadItems = await downloadItemsOf(entries, addressOf);

        // Create ZIP with all files
        const { downloadFilesAsZip } = await import("@/utils/zip-download");
        const zipName = `${share.name || t("shareManager.defaultShareName")}.zip`;
        await downloadFilesAsZip(downloadItems, zipName);

        toast.dismiss(loadingToast);
        toast.success(t("shareManager.zipDownloadSuccess"));
        if (leftOut > 0) toast.warning(t("share.messages.filesLeftOut", { count: leftOut }));
      } catch (error) {
        toast.dismiss(loadingToast);
        toast.error(t("shareManager.zipDownloadError"));
        throw error;
      }
    } catch (error) {
      console.error("Error creating ZIP:", error);
    }
  };

  const handleSelectedItemsBulkDownload = async (files: any[], folders: any[]) => {
    if (files.length === 0 && folders.length === 0) {
      toast.error(t("shareManager.noFilesToDownload"));
      return;
    }

    if (!share) {
      toast.error(t("share.errors.loadFailed"));
      return;
    }

    try {
      const loadingToast = toast.loading(t("shareManager.creatingZip"));

      try {
        const everything = pickedEntries({ files, folders }, share.files ?? [], share.folders ?? []);
        const { entries, leftOut } = leaveOut(everything, isScanBlocked);

        if (!entries.some((entry) => entry.file)) {
          toast.dismiss(loadingToast);
          toast.error(
            leftOut > 0 ? t("share.messages.filesLeftOut", { count: leftOut }) : t("shareManager.noFilesToDownload")
          );
          return;
        }

        const downloadItems = await downloadItemsOf(entries, addressOf);

        // Create ZIP with all files
        const { downloadFilesAsZip } = await import("@/utils/zip-download");
        const finalZipName = `${share.name || t("shareManager.defaultShareName")}-selected.zip`;
        await downloadFilesAsZip(downloadItems, finalZipName);

        toast.dismiss(loadingToast);
        toast.success(t("shareManager.zipDownloadSuccess"));
        if (leftOut > 0) toast.warning(t("share.messages.filesLeftOut", { count: leftOut }));
      } catch (error) {
        toast.dismiss(loadingToast);
        toast.error(t("shareManager.zipDownloadError"));
        throw error;
      }
    } catch (error) {
      console.error("Error creating ZIP:", error);
      toast.error(t("shareManager.zipDownloadError"));
    }
  };

  // Filter content based on search query
  const filteredFolders = browseState.folders.filter((folder) =>
    folder.name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredFiles = browseState.files.filter((file) =>
    file.name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  useEffect(() => {
    if (alias) {
      loadShare();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alias]);

  useEffect(() => {
    if (share) {
      const resolvedFolderId = getFolderIdFromPathSlug(urlFolderSlug, share.folders || []);
      setCurrentFolderId(resolvedFolderId);
      loadFolderContents(resolvedFolderId);
    }
  }, [share, loadFolderContents, urlFolderSlug, getFolderIdFromPathSlug]);

  return {
    // Original functionality
    isLoading,
    share,
    password,
    isPasswordModalOpen,
    isPasswordError,
    reason,
    groupName,
    setPassword,
    handlePasswordSubmit,
    handleDownload,
    handleBulkDownload,
    handleSelectedItemsBulkDownload,

    // Browse functionality
    folders: filteredFolders,
    files: filteredFiles,
    path: browseState.path,
    isBrowseLoading: browseState.isLoading,
    browseError: browseState.error,
    currentFolderId,
    searchQuery,
    navigateToFolder,
    handleSearch,
    reload: () => loadFolderContents(currentFolderId),
  };
}
