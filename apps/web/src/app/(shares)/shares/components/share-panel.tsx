"use client";

import { useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";

import { TextButton } from "@/components/calm/section-heading";
import { PanelSection, SidePanel } from "@/components/calm/side-panel";
import { GroupAccessField } from "@/components/general/group-access-field";
import { Button } from "@/components/ui/button";
import { ExpiryField } from "@/components/ui/expiry-field";
import { Field } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Textarea } from "@/components/ui/textarea";
import { useLinkLifetime } from "@/hooks/use-link-lifetime";
import { updateShare, updateSharePassword } from "@/http/endpoints";
import type { Share } from "@/http/endpoints/shares/types";
import { changedFields, formFromShare, type ShareForm } from "../lib/share-list";
import { ShareActivity } from "./share-activity";
import type { ShareDetailActions } from "./share-detail-types";
import { ShareNotificationRows } from "./share-notifications";
import { FilesPart, LinkRow, RecipientsPart } from "./share-panel-parts";

/** Name and message, password and group, end date and view limit: the fields both panels share. */
export function ShareFields({
  idPrefix,
  form,
  onChange,
  hasPassword,
  onRemovePassword,
  views,
  isOpen,
  unchangedExpiry,
}: {
  idPrefix: string;
  form: ShareForm;
  onChange: (patch: Partial<ShareForm>) => void;
  /** The share has a password now: the field then changes it, empty keeps it. */
  hasPassword?: boolean;
  onRemovePassword?: () => void;
  /** Views so far, for the hint under the view limit. */
  views?: number;
  isOpen: boolean;
  unchangedExpiry?: string;
}) {
  const t = useTranslations("shares.calm");
  const { maxDays } = useLinkLifetime();

  return (
    <>
      <PanelSection label={t("panel.details")}>
        <Field label={t("modals.nameLabel")} htmlFor={`${idPrefix}-name`}>
          <Input
            id={`${idPrefix}-name`}
            value={form.name}
            onChange={(event) => onChange({ name: event.target.value })}
            required
          />
        </Field>
        <Field label={t("modals.descriptionLabel")} htmlFor={`${idPrefix}-message`} hint={t("modals.descriptionHint")}>
          <Textarea
            id={`${idPrefix}-message`}
            rows={3}
            value={form.description}
            onChange={(event) => onChange({ description: event.target.value })}
          />
        </Field>
      </PanelSection>

      <PanelSection label={t("access")}>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field
            label={t("password")}
            htmlFor={`${idPrefix}-password`}
            hint={
              hasPassword ? (
                <>
                  {t("panel.passwordKeep")}{" "}
                  {onRemovePassword && (
                    <TextButton onClick={onRemovePassword} className="text-[12.5px]">
                      {t("panel.removePassword")}
                    </TextButton>
                  )}
                </>
              ) : (
                t("modals.passwordHint")
              )
            }
          >
            <PasswordInput
              id={`${idPrefix}-password`}
              autoComplete="new-password"
              value={form.password}
              placeholder={hasPassword ? "••••••••" : undefined}
              onChange={(event) => onChange({ password: event.target.value })}
            />
          </Field>
          <GroupAccessField
            id={`${idPrefix}-group`}
            value={form.groupId}
            enabled={isOpen}
            onChange={(groupId) => onChange({ groupId })}
          />
        </div>
      </PanelSection>

      <PanelSection label={t("panel.limits")}>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <ExpiryField
            id={`${idPrefix}-ends`}
            label={t("columns.ends")}
            hint={t("modals.expiresHint")}
            value={form.expiresAt}
            onChange={(expiresAt) => onChange({ expiresAt })}
            maxDays={maxDays}
            unchanged={unchangedExpiry}
          />
          <Field
            label={t("viewLimit")}
            htmlFor={`${idPrefix}-views`}
            hint={views === undefined ? t("modals.maxViewsHint") : t("viewLimitHint", { count: views })}
          >
            <Input
              id={`${idPrefix}-views`}
              type="number"
              min="1"
              inputMode="numeric"
              value={form.maxViews}
              onChange={(event) => onChange({ maxViews: event.target.value })}
            />
          </Field>
        </div>
      </PanelSection>
    </>
  );
}

/** Everything about one share in one place, saved with one button; files, people and emails save at once. */
export function ShareEditPanel({
  share,
  onClose,
  actions,
  smtpEnabled,
  reload,
}: {
  share: Share;
  onClose: () => void;
  actions: ShareDetailActions;
  smtpEnabled: boolean;
  reload: () => Promise<void>;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const { acceptsExpiry } = useLinkLifetime();
  const [initial] = useState(() => formFromShare(share));
  const [form, setForm] = useState(initial);
  const [isSaving, setIsSaving] = useState(false);
  const hasPassword = share.security?.hasPassword ?? false;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error(t("createShare.errors.nameRequired"));
      return;
    }
    const result = changedFields(initial, form);
    if (!result.ok) {
      toast.error(t("shares.calm.viewLimitInvalid"));
      return;
    }
    if ("expiration" in result.changes && !acceptsExpiry(form.expiresAt, initial.expiresAt)) return;

    setIsSaving(true);
    try {
      if (Object.keys(result.changes).length > 0) await updateShare({ id: share.id, ...result.changes });
      if (form.password) await updateSharePassword(share.id, { password: form.password });
      toast.success(t("shares.calm.panel.saved"));
      await reload();
      onClose();
    } catch (error) {
      console.error("Failed to save share:", error);
      toast.error(t("shares.calm.panel.saveError"));
    } finally {
      setIsSaving(false);
    }
  };

  const created = format.dateTime(new Date(share.createdAt), { day: "numeric", month: "short", year: "numeric" });

  return (
    <SidePanel
      open
      onOpenChange={(open) => !open && onClose()}
      width={660}
      title={share.name || t("shares.calm.untitled")}
      description={
        <>
          {[
            t("shares.calm.panel.created", { date: created }),
            t("shares.calm.viewsCount", { count: share.views }),
            t("shares.calm.panel.downloads", { count: share.downloads ?? 0 }),
          ].join(" · ")}
          {" · "}
          <a href="#share-activity" className="font-semibold text-primary hover:underline">
            {t("shares.calm.activity.title")}
          </a>
        </>
      }
      footer={
        <>
          <TextButton muted onClick={() => actions.onDelete(share)} className="mr-auto max-sm:hidden">
            {t("shares.calm.deleteShare")}
          </TextButton>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="share-edit-form" disabled={isSaving}>
            {isSaving ? t("common.saving") : t("shares.calm.panel.save")}
          </Button>
        </>
      }
    >
      <div className="pb-[18px] pt-3">
        <LinkRow share={share} actions={actions} />
      </div>
      <PanelSection label={t("shares.calm.files")}>
        <FilesPart share={share} actions={actions} />
      </PanelSection>
      <form id="share-edit-form" onSubmit={save}>
        <ShareFields
          idPrefix="share-edit"
          form={form}
          onChange={(patch) => setForm((current) => ({ ...current, ...patch }))}
          hasPassword={hasPassword}
          onRemovePassword={() => actions.onRemovePassword(share)}
          views={share.views}
          isOpen
          unchangedExpiry={initial.expiresAt || undefined}
        />
      </form>
      <PanelSection label={t("shares.calm.recipients")}>
        <RecipientsPart share={share} actions={actions} smtpEnabled={smtpEnabled} onChanged={reload} />
      </PanelSection>
      <PanelSection label={t("shares.calm.panel.emailsForYou")} flat>
        <div className="[&>*:first-child]:border-t-0">
          <ShareNotificationRows share={share} actions={actions} />
        </div>
      </PanelSection>
      <div id="share-activity" className="scroll-mt-4 border-t border-line pt-[18px]">
        <ShareActivity shareId={share.id} />
      </div>
      <TextButton muted onClick={() => actions.onDelete(share)} className="mb-2 sm:hidden">
        {t("shares.calm.deleteShare")}
      </TextButton>
    </SidePanel>
  );
}
