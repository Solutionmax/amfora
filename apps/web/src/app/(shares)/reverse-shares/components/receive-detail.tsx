"use client";

import { useState } from "react";
import {
  IconClock,
  IconFiles,
  IconFolderShare,
  IconPencil,
  IconPlayerPause,
  IconPlayerPlay,
  IconSettings,
  IconTrash,
} from "@tabler/icons-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { InlineFacts } from "@/components/calm/inline-facts";
import { TextButton } from "@/components/calm/section-heading";
import { PanelSection, SidePanel } from "@/components/calm/side-panel";
import { ItemMenu } from "@/components/files/item-menu";
import { linkStatus } from "@/components/general/share-tags";
import { Button } from "@/components/ui/button";
import { LineList, LineRow } from "@/components/ui/line-list";
import { Switch } from "@/components/ui/switch";
import { useSecureConfigs } from "@/hooks/use-secure-configs";
import { adminSwitchedOff } from "@/lib/admin-notifications";
import { formatFileSize } from "@/utils/format-file-size";
import type { ReverseShare } from "../hooks/use-reverse-shares";
import { parseFileTypes } from "../lib/receive-format";
import { ReceiveLinkRow } from "./receive-link-row";
import { ReceivedFilesSection } from "./received-files-section";
import { SenderRules, type SenderRulesProps } from "./sender-rules";

export interface ReceiveDetailActions extends Omit<SenderRulesProps, "reverseShare"> {
  onEdit: () => void;
  onToggleActive: () => void;
  onCopyAll: () => void;
  onCopyLink: () => void;
  onViewQrCode: () => void;
  onManageFiles: () => void;
  onFilesChanged: () => void;
  onDelete: () => void;
  /** Ask for, or stop, the email before the end date. */
  onRemind: (on: boolean) => void;
}

/** "Open until 20 Dec", "Paused", "Ended 30 Nov" or "Open, no end date". */
export function useReceiveState() {
  const t = useTranslations("reverseShares.calm.state");
  const format = useFormatter();
  return (link: Pick<ReverseShare, "expiration" | "isActive">) => {
    const status = linkStatus({ expiration: link.expiration, isActive: link.isActive });
    const date = link.expiration ? format.dateTime(new Date(link.expiration), { day: "numeric", month: "short" }) : "";
    if (status === "inactive") return t("paused");
    if (status === "expired") return t("ended", { date });
    return status === "active" ? t("openUntil", { date }) : t("open");
  };
}

/** "Senders give their name, email is optional. Only pdf, jpg and png. No password." */
function useRulesSentence() {
  const t = useTranslations("reverseShares.calm.sentence");
  const locale = useLocale();
  return (link: ReverseShare) => {
    const types = parseFileTypes(link.allowedFileTypes);
    const field = (value: string) => (["REQUIRED", "OPTIONAL", "HIDDEN"].includes(value) ? value : "OPTIONAL");
    return [
      `${t(`name.${field(link.nameFieldRequired)}`)}, ${t(`email.${field(link.emailFieldRequired)}`)}.`,
      types.length > 0
        ? t("types", { types: new Intl.ListFormat(locale, { type: "conjunction" }).format(types) })
        : t("anyType"),
      link.hasPassword ? t("password") : t("noPassword"),
    ].join(" ");
  };
}

/** The rules senders meet and the email before the end date, in a side panel. */
function RulesPanel({
  reverseShare,
  actions,
  onClose,
}: {
  reverseShare: ReverseShare;
  actions: ReceiveDetailActions;
  onClose: () => void;
}) {
  const t = useTranslations("reverseShares.calm");
  const { configs } = useSecureConfigs();
  const expiryOff = adminSwitchedOff(configs, "notifyExpiryEnabled");

  return (
    <SidePanel
      open
      onOpenChange={(open) => !open && onClose()}
      width={600}
      title={t("rules.title")}
      description={reverseShare.name || undefined}
    >
      <PanelSection label={t("form.senders")} flat>
        <SenderRules
          reverseShare={reverseShare}
          onUpdate={actions.onUpdate}
          onEditPassword={actions.onEditPassword}
          onRemovePassword={actions.onRemovePassword}
          onEditAlias={actions.onEditAlias}
        />
      </PanelSection>
      <PanelSection label={t("notify.title")} flat>
        <LineList>
          <LineRow
            icon={<IconClock stroke={1.8} />}
            title={t("notify.expiry")}
            sub={
              expiryOff
                ? t("notify.offByAdmin")
                : reverseShare.expiration
                  ? t("notify.expiryHint")
                  : t("notify.noEndDate")
            }
          >
            <Switch
              checked={!!reverseShare.expiration && !expiryOff && (reverseShare.remindBeforeExpiry ?? false)}
              disabled={!reverseShare.expiration || expiryOff}
              aria-label={t("notify.expiry")}
              onCheckedChange={actions.onRemind}
            />
          </LineRow>
        </LineList>
      </PanelSection>
    </SidePanel>
  );
}

/** One receive link: what it is, its address, three facts, the rules in a sentence and what came in per day. */
export function ReceiveDetail({ reverseShare, ...actions }: ReceiveDetailActions & { reverseShare: ReverseShare }) {
  const t = useTranslations();
  const format = useFormatter();
  const state = useReceiveState();
  const rulesSentence = useRulesSentence();
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const files = reverseShare.files ?? [];
  const name = reverseShare.name || t("reverseShares.card.untitled");
  const created = format.dateTime(new Date(reverseShare.createdAt), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <article>
      <header className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-display text-[22px] font-bold leading-tight tracking-[-0.02em]">{name}</h2>
          <p className="mt-1 text-[13px] text-ink-3">
            {t("reverseShares.calm.createdOn", { date: created })} · {state(reverseShare)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={actions.onEdit}>
            <IconPencil />
            {t("reverseShares.actions.edit")}
          </Button>
          <Button variant="outline" size="sm" onClick={actions.onToggleActive}>
            {reverseShare.isActive ? <IconPlayerPause /> : <IconPlayerPlay />}
            {reverseShare.isActive ? t("reverseShares.calm.pause") : t("reverseShares.calm.turnOn")}
          </Button>
          <ItemMenu
            label={t("reverseShares.calm.moreActionsFor", { name })}
            entries={[
              {
                key: "rules",
                label: t("reverseShares.calm.rules.title"),
                icon: IconSettings,
                onSelect: () => setIsRulesOpen(true),
              },
              ...(files.length > 0
                ? [
                    {
                      key: "manage",
                      label: t("reverseShares.calm.manageFiles"),
                      icon: IconFiles,
                      onSelect: actions.onManageFiles,
                    },
                    {
                      key: "copy",
                      label: t("reverseShares.calm.copyAll"),
                      icon: IconFolderShare,
                      onSelect: actions.onCopyAll,
                    },
                  ]
                : []),
              {
                key: "delete",
                label: t("reverseShares.calm.deleteLink"),
                icon: IconTrash,
                onSelect: actions.onDelete,
                destructive: true,
              },
            ]}
          />
        </div>
      </header>

      <ReceiveLinkRow
        reverseShare={reverseShare}
        onCopyLink={actions.onCopyLink}
        onViewQrCode={actions.onViewQrCode}
        onCreateLink={actions.onEditAlias}
      />

      <InlineFacts
        className="mt-[22px]"
        facts={[
          {
            label: t("reverseShares.calm.facts.received"),
            value: files.length,
            note: reverseShare.maxFiles
              ? t("reverseShares.calm.ofMaxFiles", { max: reverseShare.maxFiles })
              : t("reverseShares.calm.filesWord", { count: files.length }),
          },
          {
            label: t("reverseShares.calm.facts.maxPerFile"),
            value: reverseShare.maxFileSize
              ? formatFileSize(reverseShare.maxFileSize)
              : t("reverseShares.calm.unlimited"),
          },
          {
            label: t("reverseShares.calm.facts.ends"),
            value: reverseShare.expiration
              ? format.dateTime(new Date(reverseShare.expiration), { day: "numeric", month: "short", year: "numeric" })
              : t("reverseShares.calm.noEndDate"),
          },
        ]}
      />

      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line py-3.5 text-[13px]">
        <p className="min-w-0 text-ink-3">{rulesSentence(reverseShare)}</p>
        <TextButton onClick={() => setIsRulesOpen(true)}>{t("reverseShares.calm.rules.title")}</TextButton>
      </div>

      <section aria-labelledby="came-in-heading" className="mt-6">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 id="came-in-heading" className="text-[15px] font-semibold">
            {t("reverseShares.calm.cameIn")}
          </h3>
          {files.length > 0 && <TextButton onClick={actions.onCopyAll}>{t("reverseShares.calm.copyAll")}</TextButton>}
        </div>
        <ReceivedFilesSection files={files} onFileDeleted={actions.onFilesChanged} />
      </section>

      {isRulesOpen && (
        <RulesPanel reverseShare={reverseShare} actions={actions} onClose={() => setIsRulesOpen(false)} />
      )}
    </article>
  );
}
