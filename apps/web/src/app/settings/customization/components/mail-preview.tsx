"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { BrandMark } from "@/components/brand/brand-mark";
import { Field } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppInfo } from "@/contexts/app-info-context";
import { useAuth } from "@/contexts/auth-context";
import { previewMail } from "@/http/endpoints/admin";
import { contrast } from "@/lib/accent";
import type { CustomizationDraft } from "../hooks/use-customization-draft";
import { isHexColor, MAIL_FOOTER_MAX } from "../lib/draft";
import { FormBlock } from "./form-block";
import { ScaledPage } from "./preview-pages";

const WHITE = "#ffffff";
const INK = "#0e2036";
const MAIL_SIZE = { width: 600, height: 780 };
const DRAFT_SETTLE_MS = 400;

/** A small mail in the colours of the draft, so the effect of the fields above reads at a glance. */
function MailSample({ draft }: Pick<CustomizationDraft, "draft">) {
  const t = useTranslations();
  const { user } = useAuth();
  const { appLogo } = useAppInfo();
  const accent = isHexColor(draft.color) ? draft.color : undefined;
  const sender = `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || draft.name;
  const footer = draft.mailFooter.trim();

  return (
    <div
      aria-hidden="true"
      className="max-w-[320px] rounded-[10px] bg-surface-2 p-4 text-[11px] shadow-[inset_0_0_0_1px_var(--line)]"
    >
      <div className="mb-3 flex items-center gap-1.5 font-display text-[12px] font-bold">
        {appLogo ? (
          <img src={appLogo} alt="" className="size-4 object-contain" />
        ) : (
          <BrandMark className="size-4 text-primary" />
        )}
        {draft.name || "Amfora"}
      </div>
      <p className="font-display text-[13px] font-bold leading-tight">
        {t("admin.customization.mail.title", { name: sender })}
      </p>
      <p className="mb-2.5 mt-1.5 text-ink-2">{t("admin.customization.mail.text")}</p>
      <span
        className="inline-block rounded-md bg-primary px-2.5 py-[5px] font-semibold text-primary-foreground"
        style={
          // A mail gets the colour as it was chosen, with the text that reads best on it.
          accent
            ? { backgroundColor: accent, color: contrast(accent, WHITE) >= contrast(accent, INK) ? WHITE : INK }
            : undefined
        }
      >
        {t("admin.customization.mail.button")}
      </span>
      {(footer || draft.showCredit) && (
        <p className="mt-3 border-t border-line-2 pt-2 text-[10px] text-ink-3">
          {footer && <span className="block">{footer}</span>}
          {draft.showCredit && <span className="block">{t("admin.customization.mail.credit")}</span>}
        </p>
      )}
    </div>
  );
}

/** What invites and notifications look like: the sample above the footer line field. */
export function EmailsSection({ draft, update }: Pick<CustomizationDraft, "draft" | "update">) {
  const t = useTranslations();

  return (
    <FormBlock title={t("admin.customization.emails.title")} description={t("admin.customization.emails.description")}>
      <p className="text-[12.5px] text-ink-3">{t("admin.customization.emails.hint")}</p>
      <MailSample draft={draft} />
      <Field
        label={t("admin.customization.emails.footer")}
        htmlFor="mail-footer"
        hint={t("admin.customization.emails.footerHint")}
      >
        <Input
          id="mail-footer"
          value={draft.mailFooter}
          maxLength={MAIL_FOOTER_MAX}
          placeholder={t("admin.customization.emails.footerPlaceholder")}
          onChange={(event) => update("mailFooter", event.target.value.replace(/[\r\n]+/g, " "))}
        />
      </Field>
    </FormBlock>
  );
}

/**
 * The real share mail, made by the server with the mail template and the unsaved draft, drawn small.
 * It sits in a sandbox without scripts: it is only looked at.
 */
export function MailFrame({ draft }: Pick<CustomizationDraft, "draft">) {
  const t = useTranslations();
  const [mail, setMail] = useState<{ subject: string; html: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const color = isHexColor(draft.color) ? draft.color : undefined;
  const appName = draft.name.trim() || undefined;

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      previewMail({
        appName,
        color,
        footerLine: draft.mailFooter.replace(/\s+/g, " ").trim(),
        showCredit: draft.showCredit,
      })
        .then(({ data }) => {
          if (cancelled) return;
          setMail(data);
          setFailed(false);
        })
        .catch(() => !cancelled && setFailed(true));
    }, DRAFT_SETTLE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [appName, color, draft.mailFooter, draft.showCredit]);

  if (failed && !mail) return <p className="py-6 text-[12.5px] text-ink-3">{t("admin.customization.mail.failed")}</p>;
  if (!mail) return <Skeleton className="aspect-[600/780] w-full rounded-[10px]" />;

  return (
    <figure className="overflow-hidden rounded-[10px] shadow-[0_0_0_1px_var(--line),0_12px_28px_-18px_rgba(14,32,54,.35)]">
      <figcaption className="truncate border-b border-line bg-surface px-3 py-2 text-[11.5px] font-medium text-ink-2">
        {mail.subject}
      </figcaption>
      <ScaledPage size={MAIL_SIZE}>
        <iframe
          title={mail.subject}
          srcDoc={mail.html}
          sandbox=""
          className="block border-0 bg-white"
          style={{ width: MAIL_SIZE.width, height: MAIL_SIZE.height }}
        />
      </ScaledPage>
    </figure>
  );
}
