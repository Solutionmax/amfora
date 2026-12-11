"use client";

import { useTranslations } from "next-intl";

import { DeleteConfirmationModal } from "@/components/modals/delete-confirmation-modal";
import { GenerateShareLinkModal } from "@/components/modals/generate-share-link-modal";
import { QrCodeModal } from "@/components/modals/qr-code-modal";
import { ShareActionsModals } from "@/components/modals/share-actions-modals";
import type { ShareManagerHook } from "@/hooks/use-share-manager";
import type { useShareDetailActions } from "../hooks/use-share-detail-actions";
import { shareUrl } from "../lib/share-list";
import { ConfirmDialog } from "./confirm-dialog";

interface SharesModalsProps {
  shareManager: ShareManagerHook;
  detailActions: ReturnType<typeof useShareDetailActions>;
  onDeleteShare: (shareId: string) => Promise<void>;
  onSuccess: () => void;
}

/** Every dialog the shares page can open. The dialogs themselves live in components/modals. */
export function SharesModals({ shareManager, detailActions, onDeleteShare, onSuccess }: SharesModalsProps) {
  const t = useTranslations();
  const qrShare = shareManager.shareToViewQrCode;
  const removing = detailActions.itemToRemove;

  return (
    <>
      <ShareActionsModals
        shareToDelete={shareManager.shareToDelete}
        shareToEdit={shareManager.shareToEdit}
        shareToManageFiles={shareManager.shareToManageFiles}
        shareToManageRecipients={shareManager.shareToManageRecipients}
        onCloseDelete={() => shareManager.setShareToDelete(null)}
        onCloseEdit={() => shareManager.setShareToEdit(null)}
        onCloseManageFiles={() => shareManager.setShareToManageFiles(null)}
        onCloseManageRecipients={() => shareManager.setShareToManageRecipients(null)}
        onDelete={onDeleteShare}
        onEdit={shareManager.handleEdit}
        onManageFiles={shareManager.handleManageFiles}
        onManageRecipients={shareManager.handleManageRecipients}
        onSuccess={onSuccess}
        onEditFolder={shareManager.handleEditFolder}
      />

      <QrCodeModal
        isOpen={!!qrShare?.alias?.alias}
        onClose={() => shareManager.setShareToViewQrCode(null)}
        shareLink={qrShare?.alias?.alias ? shareUrl(window.location.origin, qrShare.alias.alias) : ""}
        shareName={qrShare?.name || t("shares.calm.untitled")}
      />

      <DeleteConfirmationModal
        isOpen={!!shareManager.sharesToDelete}
        onClose={() => shareManager.setSharesToDelete(null)}
        onConfirm={shareManager.handleDeleteBulk}
        title={t("shareActions.bulkDeleteTitle")}
        description={t("shareActions.bulkDeleteConfirmation", { count: shareManager.sharesToDelete?.length || 0 })}
        files={shareManager.sharesToDelete?.map((share) => share.name || t("shares.calm.untitled")) || []}
        itemType="shares"
      />

      <GenerateShareLinkModal
        share={shareManager.shareToGenerateLink}
        shareId={shareManager.shareToGenerateLink?.id || null}
        onClose={() => shareManager.setShareToGenerateLink(null)}
        onGenerate={shareManager.handleGenerateLink}
        onSuccess={onSuccess}
      />

      <ConfirmDialog
        open={!!removing}
        title={t("shares.calm.removeTitle", { name: removing?.item.name ?? "" })}
        description={t("shares.calm.removeText")}
        confirmLabel={t("shares.calm.remove")}
        onConfirm={detailActions.confirmRemoveItem}
        onClose={() => detailActions.setItemToRemove(null)}
      />
    </>
  );
}
