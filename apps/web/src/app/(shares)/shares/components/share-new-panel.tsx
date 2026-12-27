"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { PanelSection, SidePanel } from "@/components/calm/side-panel";
import { isScanBlocked } from "@/components/files/scan-status";
import { FileTree } from "@/components/tables/files-tree";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useStartingExpiry } from "@/hooks/use-link-lifetime";
import { createShare, createShareAlias, listFiles } from "@/http/endpoints";
import type { FileItem } from "@/http/endpoints/files/types";
import { listFolders } from "@/http/endpoints/folders";
import type { FolderItem } from "@/http/endpoints/folders/types";
import { customNanoid } from "@/lib/utils";
import { parseViewLimit, type ShareForm } from "../lib/share-list";
import { ShareFields } from "./share-panel";

const ALIAS_LETTERS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const EMPTY: ShareForm = { name: "", description: "", expiresAt: "", maxViews: "", groupId: null, password: "" };

/** Pick what to share and how; the share gets its link at once, then opens for editing. */
export function ShareNewPanel({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const t = useTranslations();
  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const update = (patch: Partial<ShareForm>) => setForm((current) => ({ ...current, ...patch }));
  const { acceptsExpiry } = useStartingExpiry(true, (expiresAt) => update({ expiresAt }));

  useEffect(() => {
    let isCurrent = true;
    Promise.all([listFiles(), listFolders()])
      .then(([fileList, folderList]) => {
        if (!isCurrent) return;
        // A file that is being checked or is blocked cannot be shared, and would stop the whole share.
        setFiles((fileList.data.files ?? []).filter((file) => !isScanBlocked(file)));
        setFolders(folderList.data.folders ?? []);
      })
      .catch((error) => {
        console.error("Error loading files and folders:", error);
        toast.error(t("common.unexpectedError"));
      })
      .finally(() => isCurrent && setIsLoading(false));
    return () => {
      isCurrent = false;
    };
  }, [t]);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error(t("createShare.errors.nameRequired"));
      return;
    }
    if (picked.length === 0) {
      toast.error(t("createShare.errors.selectItems"));
      return;
    }
    const limit = parseViewLimit(form.maxViews);
    if (!limit.ok) {
      toast.error(t("shares.calm.viewLimitInvalid"));
      return;
    }
    if (!acceptsExpiry(form.expiresAt)) return;

    setIsSaving(true);
    try {
      const { data } = await createShare({
        name: form.name.trim(),
        description: form.description || undefined,
        password: form.password || undefined,
        expiration: form.expiresAt ? new Date(form.expiresAt).toISOString() : undefined,
        maxViews: limit.value ?? undefined,
        groupId: form.groupId,
        files: picked.filter((id) => files.some((file) => file.id === id)),
        folders: picked.filter((id) => folders.some((folder) => folder.id === id)),
      });
      await createShareAlias(data.share.id, { alias: customNanoid(10, ALIAS_LETTERS) });
      toast.success(t("createShare.success"));
      onCreated(data.share.id);
    } catch (error) {
      console.error("Error creating share:", error);
      toast.error(t("createShare.error"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SidePanel
      open
      onOpenChange={(open) => !open && !isSaving && onClose()}
      width={660}
      title={t("shares.calm.newShare")}
      description={t("shares.calm.panel.newDescription")}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="share-new-form" disabled={isSaving}>
            {isSaving ? t("common.creating") : t("shares.calm.modals.createAndLink")}
          </Button>
        </>
      }
    >
      <form id="share-new-form" onSubmit={create}>
        <PanelSection label={t("shares.calm.files")}>
          <div className="grid gap-2.5">
            <div className="flex items-center gap-3">
              <Input
                type="search"
                aria-label={t("common.search")}
                placeholder={t("searchBar.placeholder")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                // Enter searches; it does not send the form, which would make the share.
                onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
                disabled={isLoading}
              />
              <span className="shrink-0 text-[12.5px] text-ink-3">
                {t("shares.calm.modals.selectedCount", { count: picked.length })}
              </span>
            </div>
            {isLoading ? (
              <div aria-hidden className="space-y-3 py-2">
                {[0, 1, 2].map((row) => (
                  <Skeleton key={row} className="h-4 w-3/5" />
                ))}
              </div>
            ) : (
              <FileTree
                files={files}
                folders={folders}
                selectedItems={picked}
                onSelectionChange={setPicked}
                maxHeight="260px"
                searchQuery={search}
              />
            )}
          </div>
        </PanelSection>
        <ShareFields idPrefix="share-new" form={form} onChange={update} isOpen />
      </form>
    </SidePanel>
  );
}
