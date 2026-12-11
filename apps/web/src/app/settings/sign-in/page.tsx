"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { CalmNote } from "@/components/admin/parts";
import { PartForm } from "../components/part-form";

export default function SignInSettingsPage() {
  const t = useTranslations();

  return (
    <PartForm
      partId="sign-in"
      after={
        <CalmNote rule>
          {t.rich("admin.settings.movedToExternal", {
            link: (chunks) => (
              <Link href="/settings/external-sign-in" className="font-semibold text-primary hover:underline">
                {chunks}
              </Link>
            ),
          })}
        </CalmNote>
      }
    />
  );
}
