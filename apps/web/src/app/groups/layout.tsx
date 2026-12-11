import { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();

  return {
    title: t("admin.nav.groups"),
  };
}

export default function GroupsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
