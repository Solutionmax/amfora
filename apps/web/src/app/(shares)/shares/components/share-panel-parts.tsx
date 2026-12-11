"use client";

import { useState, type FormEvent } from "react";
import { IconCopy, IconExternalLink, IconFolder, IconLink, IconMail, IconQrcode } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { ListRow } from "@/components/calm/list-row";
import { TextButton } from "@/components/calm/section-heading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addRecipients, removeRecipients } from "@/http/endpoints";
import type { Share } from "@/http/endpoints/shares/types";
import { getFileIcon } from "@/utils/file-icons";
import { formatFileSize } from "@/utils/format-file-size";
import { filesInFolder, topLevelItems } from "../lib/share-list";
import type { ShareDetailActions } from "./share-detail-types";

/** The address with Copy link, the QR code and open; the last part can be changed. */
export function LinkRow({ share, actions }: { share: Share; actions: ShareDetailActions }) {
  const t = useTranslations("shares.calm");
  const alias = share.alias?.alias;
  const host = typeof window === "undefined" ? "" : window.location.host;

  if (!alias) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-line-2 py-1.5 pl-4 pr-1.5">
        <span className="min-w-0 flex-1 py-1 text-[13.5px] text-ink-3">{t("noLink")}</span>
        <Button variant="outline" size="sm" onClick={() => actions.onLink(share)}>
          <IconLink />
          {t("createLink")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex h-9 min-w-0 flex-1 basis-[260px] items-center gap-2 rounded-[var(--radius)] border border-line-2 pl-3.5 pr-1.5">
        <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink-3">
          {host}/s/ <b className="font-medium text-ink">{alias}</b>
        </code>
        <TextButton onClick={() => actions.onLink(share)} aria-label={t("changeLink")} className="text-[12.5px]">
          {t("change")}
        </TextButton>
      </div>
      <Button variant="outline" onClick={() => actions.onCopyLink(share)} className="max-sm:flex-1">
        <IconCopy />
        {t("copyLink")}
      </Button>
      <Button variant="ghost" size="icon" aria-label={t("qrCode")} onClick={() => actions.onShowQr(share)}>
        <IconQrcode />
      </Button>
      <Button variant="ghost" size="icon" aria-label={t("openLink")} asChild>
        <a href={`/s/${alias}`} target="_blank" rel="noopener noreferrer">
          <IconExternalLink />
        </a>
      </Button>
    </div>
  );
}

/** What the share holds, each with Remove, then Add files and Download all. */
export function FilesPart({ share, actions }: { share: Share; actions: ShareDetailActions }) {
  const t = useTranslations("shares.calm");
  const { folders, files } = topLevelItems({ folders: share.folders ?? [], files: share.files ?? [] });

  return (
    <div className="grid gap-1">
      {folders.length === 0 && files.length === 0 && <p className="pt-2.5 text-[13px] text-ink-3">{t("noFiles")}</p>}
      <div className="[&>*:first-child]:before:hidden">
        {folders.map((folder) => (
          <ListRow
            key={folder.id}
            icon={<IconFolder />}
            title={folder.name}
            sub={t("folderFiles", { count: filesInFolder(share, folder.id) })}
            end={
              <TextButton
                muted
                aria-label={t("removeLabel", { name: folder.name })}
                onClick={() => actions.onRemoveItem(share, { kind: "folder", id: folder.id, name: folder.name })}
              >
                {t("remove")}
              </TextButton>
            }
          />
        ))}
        {files.map((file) => {
          const { icon: FileIcon } = getFileIcon(file.name);
          return (
            <ListRow
              key={file.id}
              icon={<FileIcon />}
              title={file.name}
              sub={formatFileSize(Number(file.size) || 0)}
              end={
                <TextButton
                  muted
                  aria-label={t("removeLabel", { name: file.name })}
                  onClick={() => actions.onRemoveItem(share, { kind: "file", id: file.id, name: file.name })}
                >
                  {t("remove")}
                </TextButton>
              }
            />
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-[18px] pt-2">
        <TextButton onClick={() => actions.onManageFiles(share)} className="text-ink hover:text-primary">
          {t("addFiles")}
        </TextButton>
        {(share.files?.length ?? 0) > 0 && (
          <TextButton onClick={() => actions.onDownloadAll(share)} className="text-ink hover:text-primary">
            {t("downloadAll")}
          </TextButton>
        )}
      </div>
    </div>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Add or remove people by email, and send them the link. Saved at once, apart from the form. */
export function RecipientsPart({
  share,
  actions,
  smtpEnabled,
  onChanged,
}: {
  share: Share;
  actions: ShareDetailActions;
  smtpEnabled: boolean;
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations("shares.calm");
  const [email, setEmail] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const recipients = share.recipients ?? [];

  const change = async (run: () => Promise<unknown>) => {
    setIsBusy(true);
    try {
      await run();
      await onChanged();
      return true;
    } catch (error) {
      console.error("Failed to change recipients:", error);
      toast.error(t("panel.recipientError"));
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const value = email.trim().toLowerCase();
    if (!EMAIL.test(value)) {
      toast.error(t("panel.invalidEmail"));
      return;
    }
    if (recipients.some((recipient) => recipient.email.toLowerCase() === value)) {
      setEmail("");
      return;
    }
    if (await change(() => addRecipients(share.id, { emails: [value] }))) setEmail("");
  };

  return (
    <div className="grid gap-2">
      <form onSubmit={add} className="flex gap-2">
        <Input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={t("panel.addEmail")}
          aria-label={t("panel.addEmail")}
          disabled={isBusy}
        />
        <Button type="submit" variant="outline" disabled={isBusy || !email.trim()}>
          {t("panel.add")}
        </Button>
      </form>
      {recipients.length > 0 && (
        <div className="[&>*:first-child]:before:hidden">
          {recipients.map((recipient) => (
            <ListRow
              key={recipient.id}
              icon={<IconMail />}
              title={recipient.email}
              end={
                <TextButton
                  muted
                  disabled={isBusy}
                  aria-label={t("panel.removeRecipient", { email: recipient.email })}
                  onClick={() => void change(() => removeRecipients(share.id, { emails: [recipient.email] }))}
                >
                  {t("remove")}
                </TextButton>
              }
            />
          ))}
        </div>
      )}
      {recipients.length > 0 &&
        (smtpEnabled && share.alias?.alias ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1">
            <Button variant="outline" size="sm" onClick={() => actions.onNotify(share)}>
              <IconMail />
              {t("notifyAll")}
            </Button>
            <span className="text-[12.5px] text-ink-3">{t("panel.sendHint")}</span>
          </div>
        ) : (
          <p className="text-[12.5px] text-ink-3">{smtpEnabled ? t("noLink") : t("smtpOff")}</p>
        ))}
    </div>
  );
}
