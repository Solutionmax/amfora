"use client";

import { useEffect, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { AdminPage } from "@/components/admin/admin-page";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { useUpdateStatus } from "@/hooks/use-update-status";
import { SettingsAreaProvider } from "./settings-context";
import { SettingsRail } from "./settings-rail";

function Shell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const loadUpdate = useUpdateStatus((store) => store.load);

  // The dot in the rail and the line on the overview. A failing check is told on General.
  useEffect(() => {
    loadUpdate().catch(() => undefined);
  }, [loadUpdate]);

  return (
    <AdminPage title={t("settings.pageTitle")} subline={t("admin.settings.subline")}>
      <div className="mt-7 grid gap-12 lg:mt-[30px] lg:grid-cols-[196px_minmax(0,1fr)]">
        <div className="hidden lg:block">
          <div className="sticky top-8">
            <SettingsRail />
          </div>
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </AdminPage>
  );
}

/** The settings area: its own header and rail around every part. Administrators only. */
export function SettingsShell({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute requireAdmin>
      <SettingsAreaProvider>
        <Shell>{children}</Shell>
      </SettingsAreaProvider>
    </ProtectedRoute>
  );
}
