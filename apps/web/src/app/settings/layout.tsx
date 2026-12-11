import { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SettingsShell } from "./components/settings-shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();

  return {
    title: `${t("settings.pageTitle")}`,
  };
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <SettingsShell>{children}</SettingsShell>;
}
