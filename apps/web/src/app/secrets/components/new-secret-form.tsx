"use client";

import { useMemo, useState, type FormEvent } from "react";
import { IconLock } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { SectionHeading } from "@/components/calm/section-heading";
import { emptyDraft, isDraftReady, SecretFields, type SecretDraft } from "@/components/secrets/secret-fields";
import { Button } from "@/components/ui/button";
import type { SecretLimits } from "@/http/endpoints/secrets";
import { secretOptions } from "../lib/secret-options";

/** New secret, always open in the side column; lifetime and opens follow the limits the administrator set. */
export function NewSecretForm({
  limits,
  isBusy,
  onCreate,
}: {
  limits: SecretLimits;
  isBusy: boolean;
  /** Resolves true when the secret was made, so the form can clear itself. */
  onCreate: (draft: SecretDraft) => Promise<boolean>;
}) {
  const t = useTranslations();
  const options = useMemo(() => secretOptions(limits), [limits]);
  const [draft, setDraft] = useState<SecretDraft>(() => emptyDraft(options));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isDraftReady(draft)) return;
    if (await onCreate(draft)) setDraft(emptyDraft(options));
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-[18px]" aria-labelledby="new-secret-heading">
      <SectionHeading as="h2" title={<span id="new-secret-heading">{t("secrets.form.title")}</span>} className="mb-0" />
      <SecretFields
        draft={draft}
        onChange={setDraft}
        limits={limits}
        options={options}
        showLabel
        segmented
        autoFocus={false}
        disabled={isBusy}
      />
      <Button type="submit" size="lg" className="w-full" disabled={isBusy || !isDraftReady(draft)}>
        <IconLock />
        {isBusy ? t("secrets.form.sealing") : t("secrets.form.create")}
      </Button>
    </form>
  );
}
