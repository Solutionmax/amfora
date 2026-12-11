"use client";

import Link from "next/link";
import { IconLock } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { CalmNote } from "@/components/admin/parts";
import { Field, FormSection } from "@/components/ui/form-section";
import { PartForm } from "../components/part-form";
import { useSettingsArea } from "../components/settings-context";
import { VersionBand } from "../components/version-band";

/** Where people reach this server. Set at install time, shown here to read. */
function ServerBand() {
  const t = useTranslations();
  const { values } = useSettingsArea();
  const address = values.serverUrl || (typeof window === "undefined" ? "" : window.location.origin);

  return (
    <FormSection title={t("admin.settings.server.title")} description={t("admin.settings.server.description")}>
      <Field
        label={t("admin.fields.serverUrl.title")}
        htmlFor="server-url"
        hint={t("admin.fields.serverUrl.description")}
      >
        <div className="relative flex items-center">
          <input
            id="server-url"
            readOnly
            value={address}
            className="mono h-10 w-full rounded-lg border border-line bg-surface-2 pl-3 pr-10 text-[12.5px] text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
          />
          <IconLock className="pointer-events-none absolute right-3 size-4 text-ink-icon" aria-hidden="true" />
        </div>
      </Field>
    </FormSection>
  );
}

export default function GeneralSettingsPage() {
  const t = useTranslations();

  return (
    <PartForm
      partId="general"
      before={
        <>
          <ServerBand />
          <VersionBand />
        </>
      }
      after={
        <CalmNote rule>
          {t.rich("admin.settings.movedToCustomization", {
            link: (chunks) => (
              <Link href="/settings/customization" className="font-semibold text-primary hover:underline">
                {chunks}
              </Link>
            ),
          })}
        </CalmNote>
      }
    />
  );
}
