"use client";

import { IconCopy } from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";

import { Ledger, QuietNote } from "@/components/calm/ledger";
import { SectionHeading, TextButton } from "@/components/calm/section-heading";
import { Button } from "@/components/ui/button";
import type { Secret } from "@/http/endpoints/secrets";
import { copyText } from "@/lib/clipboard";

/** The side column for one secret. The link shows only right after making it, the text never. */
export function SecretDetail({
  secret,
  freshLink,
  onDelete,
  onNew,
}: {
  secret: Secret;
  /** Set only for the secret made in this tab a moment ago. */
  freshLink: string | null;
  onDelete: (secret: Secret) => void;
  onNew: () => void;
}) {
  const t = useTranslations("secrets");
  const format = useFormatter();
  const isWaiting = secret.status === "waiting";

  const moment = (value: string) =>
    format.dateTime(new Date(value), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  const copy = async () => {
    if (!freshLink) return;
    try {
      await copyText(freshLink);
      toast.success(t("linkCopied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  const openedText = () => {
    if (secret.status === "burned") return t("burnedText");
    if (!secret.lastOpenedAt) return isWaiting ? t("notOpened") : t("neverOpened");
    const last = t("lastOpened", { when: moment(secret.lastOpenedAt) });
    const next = isWaiting
      ? t("leftThenDestroyed", { count: secret.maxOpens - secret.opens })
      : t("destroyedAfterLast");
    return `${last} ${next}`;
  };

  return (
    <article>
      <SectionHeading
        as="h2"
        title={secret.label || t("untitled")}
        action={<TextButton onClick={onNew}>{t("newSecret")}</TextButton>}
      />

      {freshLink ? (
        <>
          <div className="mt-2 rounded-xl bg-primary-soft p-[18px]">
            <p className="text-[13.5px] font-semibold">{t("copyNowTitle")}</p>
            <p className="mt-1 text-[12.5px] text-ink-2">{t("copyNowText")}</p>
            <code
              data-testid="secret-link"
              className="mt-3 block truncate rounded-[var(--radius)] border border-line-2 bg-surface px-3 py-2 font-mono text-[12.5px]"
            >
              {freshLink.replace(/^https?:\/\//, "")}
            </code>
            <Button className="mt-2 w-full" onClick={() => void copy()}>
              <IconCopy />
              {t("copyLink")}
            </Button>
          </div>
          <a
            href={freshLink}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-block rounded-sm text-[13px] font-semibold text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-primary/35"
          >
            {t("openPage")}
          </a>
        </>
      ) : (
        <QuietNote className="mt-2">
          <b className="block font-semibold text-ink-2">{isWaiting ? t("linkGoneTitle") : t("textGoneTitle")}</b>
          {isWaiting ? t("linkGoneText") : t("textGoneText")}
        </QuietNote>
      )}

      <Ledger
        gap
        rows={[
          { label: t("facts.status"), value: t(`status.${secret.status}`) },
          { label: t("facts.opened"), value: t("opensOf", { opens: secret.opens, max: secret.maxOpens }) },
          {
            label: secret.status === "expired" ? t("facts.expired") : t("facts.expires"),
            value: moment(secret.expiresAt),
          },
          { label: t("form.passphrase"), value: secret.hasPassphrase ? t("on") : t("off") },
          { label: t("encryption"), value: t("inBrowser") },
        ]}
      />
      <QuietNote className="mt-2">{openedText()}</QuietNote>

      <TextButton muted className="mt-5" onClick={() => onDelete(secret)}>
        {isWaiting ? t("delete") : t("deleteRecord")}
      </TextButton>
    </article>
  );
}
