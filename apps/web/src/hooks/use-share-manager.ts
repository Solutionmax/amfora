"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { isScanBlocked, type ScanInfo } from "@/components/files/scan-status";
import { useNotifyRecipients } from "@/hooks/use-notify-recipients";
import { addRecipients, createShareAlias, deleteShare, updateShare } from "@/http/endpoints";
import { listFiles } from "@/http/endpoints/files";
import { listFolders, updateFolder } from "@/http/endpoints/folders";
import type { Share } from "@/http/endpoints/shares/types";
import { getCachedDownloadUrl } from "@/lib/download-url-cache";
import { downloadItemsOf, leaveOut, pickedEntries } from "@/utils/zip-entries";

/** What a visitor of the share would get: the shared files, and what the shared folders hold now. */
async function shareEntries(share: Share) {
  const [files, folders] =
    share.folders.length > 0
      ? await Promise.all([listFiles(), listFolders()]).then(([a, b]) => [a.data.files, b.data.folders] as const)
      : [[], []];
  return leaveOut(
    pickedEntries<ScanInfo & { name: string; objectName: string; folderId?: string | null }>(
      { files: share.files, folders: share.folders },
      files,
      folders
    ),
    isScanBlocked
  );
}

export interface ShareManagerHook {
  shareToDelete: Share | null;
  shareToEdit: Share | null;
  shareToManageFiles: Share | null;
  shareToManageRecipients: Share | null;
  shareToManageSecurity: Share | null;
  shareToManageExpiration: Share | null;
  shareToViewDetails: Share | null;
  shareToGenerateLink: Share | null;
  shareToViewQrCode: Share | null;
  sharesToDelete: Share[] | null;
  setShareToDelete: (share: Share | null) => void;
  setShareToEdit: (share: Share | null) => void;
  setShareToManageFiles: (share: Share | null) => void;
  setShareToManageRecipients: (share: Share | null) => void;
  setShareToManageSecurity: (share: Share | null) => void;
  setShareToManageExpiration: (share: Share | null) => void;
  setShareToViewDetails: (share: Share | null) => void;
  setShareToGenerateLink: (share: Share | null) => void;
  setShareToViewQrCode: (share: Share | null) => void;
  setSharesToDelete: (shares: Share[] | null) => void;
  /** Resolves true when the share was deleted. */
  handleDelete: (shareId: string) => Promise<boolean>;
  handleBulkDelete: (shares: Share[]) => void;
  handleBulkDownload: (shares: Share[]) => void;
  handleDownloadShareFiles: (share: Share) => Promise<void>;
  handleBulkDownloadWithZip: (shares: Share[], zipName: string) => Promise<void>;
  handleDeleteBulk: () => Promise<void>;
  handleEdit: (shareId: string, data: any) => Promise<void>;
  handleUpdateSecurity: (share: Share) => Promise<void>;
  handleUpdateExpiration: (share: Share) => Promise<void>;
  handleManageFiles: () => Promise<void>;
  handleManageRecipients: (shareId: string, recipients: any[]) => Promise<void>;
  handleGenerateLink: (shareId: string, alias: string) => Promise<void>;
  handleNotifyRecipients: (share: Share) => Promise<void>;
  setClearSelectionCallback?: (callback: () => void) => void;
  handleEditFolder: (folderId: string, newName: string, description?: string) => Promise<void>;
}

export function useShareManager(onSuccess: () => void) {
  const t = useTranslations();
  const notify = useNotifyRecipients();
  const [shareToDelete, setShareToDelete] = useState<Share | null>(null);
  const [shareToEdit, setShareToEdit] = useState<Share | null>(null);
  const [shareToManageFiles, setShareToManageFiles] = useState<Share | null>(null);
  const [shareToManageRecipients, setShareToManageRecipients] = useState<Share | null>(null);
  const [shareToManageSecurity, setShareToManageSecurity] = useState<Share | null>(null);
  const [shareToManageExpiration, setShareToManageExpiration] = useState<Share | null>(null);
  const [shareToViewDetails, setShareToViewDetails] = useState<Share | null>(null);
  const [shareToGenerateLink, setShareToGenerateLink] = useState<Share | null>(null);
  const [shareToViewQrCode, setShareToViewQrCode] = useState<Share | null>(null);
  const [sharesToDelete, setSharesToDelete] = useState<Share[] | null>(null);
  const [clearSelectionCallback, setClearSelectionCallbackState] = useState<(() => void) | null>(null);

  const setClearSelectionCallback = useCallback((callback: () => void) => {
    setClearSelectionCallbackState(() => callback);
  }, []);

  const handleDelete = async (shareId: string) => {
    try {
      await deleteShare(shareId);
      toast.success(t("shareManager.deleteSuccess"));
      onSuccess();
      setShareToDelete(null);
      return true;
    } catch {
      toast.error(t("shareManager.deleteError"));
      return false;
    }
  };

  const handleBulkDelete = (shares: Share[]) => {
    setSharesToDelete(shares);
  };

  const handleDeleteBulk = async () => {
    if (!sharesToDelete) return;

    const loadingToast = toast.loading(t("shareManager.bulkDeleteLoading", { count: sharesToDelete.length }));

    try {
      // One after another: the server writes them in turn anyway, and a large selection sent
      // all at once only waits in line there until requests give up.
      for (const share of sharesToDelete) {
        await deleteShare(share.id);
      }
      toast.dismiss(loadingToast);
      toast.success(t("shareManager.bulkDeleteSuccess", { count: sharesToDelete.length }));
      setSharesToDelete(null);
      onSuccess();

      if (clearSelectionCallback) {
        clearSelectionCallback();
      }
    } catch {
      toast.dismiss(loadingToast);
      toast.error(t("shareManager.bulkDeleteError"));
      // Part of the selection may already be gone. Reload and start the selection over, so trying
      // again only asks for what is left.
      setSharesToDelete(null);
      onSuccess();
      clearSelectionCallback?.();
    }
  };

  // The edit dialog says how it went, once; a refusal reaches it so it does not report success.
  const handleEdit = async (shareId: string, data: any) => {
    await updateShare({ id: shareId, ...data });
    onSuccess();
    setShareToEdit(null);
  };

  const handleUpdateSecurity = async (share: Share) => {
    setShareToManageSecurity(share);
  };

  const handleUpdateExpiration = async (share: Share) => {
    setShareToManageExpiration(share);
  };

  const handleManageFiles = async () => {
    try {
      toast.success(t("shareManager.filesUpdateSuccess"));
      onSuccess();
      setShareToManageFiles(null);
    } catch {
      toast.error(t("shareManager.filesUpdateError"));
    }
  };

  const handleManageRecipients = async (shareId: string, recipients: string[]) => {
    try {
      await addRecipients(shareId, { emails: recipients });
      toast.success(t("shareManager.recipientsUpdateSuccess"));
      onSuccess();
      setShareToManageRecipients(null);
    } catch {
      toast.error(t("shareManager.recipientsUpdateError"));
    }
  };

  // The link dialog says how it went, once.
  const handleGenerateLink = async (shareId: string, alias: string) => {
    await createShareAlias(shareId, { alias });
    onSuccess();
  };

  const handleNotifyRecipients = async (share: Share) => {
    await notify(share.id, { success: t("shareManager.notifySuccess"), error: t("shareManager.notifyError") });
  };

  const handleBulkDownloadWithZip = async (shares: Share[], zipName: string) => {
    try {
      if (shares.length === 1) {
        const share = shares[0];

        const loadingToast = toast.loading(t("shareManager.preparingDownload"));

        try {
          const { entries, leftOut } = await shareEntries(share);
          if (!entries.some((entry) => entry.file)) {
            toast.dismiss(loadingToast);
            toast.error(
              leftOut > 0 ? t("share.messages.filesLeftOut", { count: leftOut }) : t("shareManager.noFilesToDownload")
            );
            return;
          }

          const downloadItems = await downloadItemsOf(entries, (file) => getCachedDownloadUrl(file.objectName));

          // Create ZIP with all files
          const { downloadFilesAsZip } = await import("@/utils/zip-download");
          await downloadFilesAsZip(downloadItems, zipName.endsWith(".zip") ? zipName : `${zipName}.zip`);

          toast.dismiss(loadingToast);
          toast.success(t("shareManager.zipDownloadSuccess"));
          if (leftOut > 0) toast.warning(t("share.messages.filesLeftOut", { count: leftOut }));

          if (clearSelectionCallback) {
            clearSelectionCallback();
          }
        } catch (error) {
          toast.dismiss(loadingToast);
          toast.error(t("shareManager.zipDownloadError"));
          throw error;
        }
      } else {
        toast.error(t("shareManager.errors.multipleDownloadNotSupported"));
      }
    } catch (error) {
      console.error("Error creating ZIP:", error);
    }
  };

  const handleBulkDownload = (shares: Share[]) => {
    const zipName =
      shares.length === 1
        ? `${shares[0].name || t("shareManager.defaultShareName")}.zip`
        : t("shareManager.multipleSharesZipName", { count: shares.length });
    handleBulkDownloadWithZip(shares, zipName);
  };

  const handleDownloadShareFiles = async (share: Share) => {
    const totalFiles = share.files?.length || 0;
    const totalFolders = share.folders?.length || 0;

    if (totalFiles === 0 && totalFolders === 0) {
      toast.error(t("shareManager.noFilesToDownload"));
      return;
    }

    if (totalFiles === 1 && totalFolders === 0) {
      const file = share.files[0];
      try {
        const loadingToast = toast.loading(t("shareManager.downloading"));
        const url = await getCachedDownloadUrl(file.objectName);

        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        toast.dismiss(loadingToast);
        toast.success(t("shareManager.downloadSuccess"));
      } catch (error) {
        console.error("Download error:", error);
        toast.error(t("shareManager.downloadError"));
      }
    } else {
      const zipName = `${share.name || t("shareManager.defaultShareName")}.zip`;
      await handleBulkDownloadWithZip([share], zipName);
    }
  };

  return {
    shareToDelete,
    shareToEdit,
    shareToManageFiles,
    shareToManageRecipients,
    shareToManageSecurity,
    shareToManageExpiration,
    shareToViewDetails,
    shareToGenerateLink,
    shareToViewQrCode,
    sharesToDelete,
    setShareToDelete,
    setShareToEdit,
    setShareToManageFiles,
    setShareToManageRecipients,
    setShareToManageSecurity,
    setShareToManageExpiration,
    setShareToViewDetails,
    setShareToGenerateLink,
    setShareToViewQrCode,
    setSharesToDelete,
    handleDelete,
    handleBulkDelete,
    handleDeleteBulk,
    handleEdit,
    handleUpdateSecurity,
    handleUpdateExpiration,
    handleManageFiles,
    handleManageRecipients,
    handleGenerateLink,
    handleNotifyRecipients,
    handleBulkDownload,
    handleDownloadShareFiles,
    handleBulkDownloadWithZip,
    setClearSelectionCallback,
    handleEditFolder: async (folderId: string, newName: string, description?: string) => {
      try {
        await updateFolder(folderId, { name: newName, description });
        toast.success(t("shareManager.updateSuccess"));
        onSuccess();
      } catch {
        toast.error(t("shareManager.updateError"));
      }
    },
  };
}
