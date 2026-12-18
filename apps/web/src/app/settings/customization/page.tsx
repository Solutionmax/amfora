"use client";

import type { KeyboardEvent } from "react";
import { useTranslations } from "next-intl";

import { LoadError } from "@/app/settings/components/load-error";
import { PartHead } from "@/app/settings/components/part-head";
import { useSettingsArea } from "@/app/settings/components/settings-context";
import { normalizePublicTheme } from "@/components/brand/public-theme";
import { BlockSave } from "@/components/ui/block-save";
import { LeaveGuard } from "@/components/ui/leave-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppInfo } from "@/contexts/app-info-context";
import { blockKeyAction } from "@/lib/block-save";
import { AppearanceSection } from "./components/appearance-section";
import { BrandSection } from "./components/brand-section";
import { BrandpackSection } from "./components/brandpack-section";
import { EmailsSection, MailFrame } from "./components/mail-preview";
import { PreviewPanel } from "./components/preview-panel";
import { PublicPagesSection } from "./components/public-pages-section";
import { useCustomizationDraft } from "./hooks/use-customization-draft";

const SKELETON_BLOCKS = 3;
const LAYOUT = "grid items-start gap-12 xl:grid-cols-[minmax(0,1fr)_268px] xl:gap-9";

function CustomizationSkeleton() {
  return (
    <div aria-hidden="true" className={LAYOUT}>
      <div>
        {Array.from({ length: SKELETON_BLOCKS }, (_, index) => (
          <div
            key={index}
            className="grid gap-4 border-t border-line py-8 first:border-t-0 first:pt-0 md:grid-cols-[136px_minmax(0,1fr)] md:gap-7"
          >
            <div className="grid content-start gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-32" />
            </div>
            <div className="grid gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-2/3" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="h-[360px] rounded-[10px]" />
    </div>
  );
}

function CustomizationForm() {
  const t = useTranslations();
  const form = useCustomizationDraft();

  // Enter in a field saves the draft, Escape puts it back; keys from lists drawn elsewhere are left alone.
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (!(event.target instanceof HTMLElement) || !event.currentTarget.contains(event.target)) return;
    const action = blockKeyAction(
      { key: event.key, defaultPrevented: event.defaultPrevented, isComposing: event.nativeEvent.isComposing },
      { tagName: event.target.tagName, type: (event.target as HTMLInputElement).type }
    );
    if (action === "save") {
      event.preventDefault();
      void form.save();
    } else if (action === "discard" && form.state !== "idle" && form.state !== "saving") {
      event.preventDefault();
      form.discard();
    }
  };

  const saveLine = (
    <BlockSave
      state={form.state}
      changes={form.changes}
      reason={form.reason}
      invalidText={t("ui.blockSave.fixMarked")}
      onSave={() => void form.save()}
      onDiscard={form.discard}
    />
  );

  return (
    <div className={LAYOUT}>
      <form onSubmit={(event) => event.preventDefault()} onKeyDown={onKeyDown} className="min-w-0" noValidate>
        <BrandSection draft={form.draft} update={form.update} problems={form.problems} />
        <AppearanceSection draft={form.draft} update={form.update} problems={form.problems} />
        <PublicPagesSection draft={form.draft} update={form.update} hasBrandpack={form.hasBrandpack} />
        <EmailsSection draft={form.draft} update={form.update} />
        <BrandpackSection draft={form.draft} update={form.update} hasBrandpack={form.hasBrandpack} />
        {/* Narrower screens show the preview below the form: the line stays in view at the bottom while the form scrolls. */}
        <div className="bsave-dock sticky bottom-0 z-10 xl:hidden">{saveLine}</div>
      </form>
      <div className="xl:sticky xl:top-8">
        <PreviewPanel
          name={form.draft.name}
          description={form.draft.description}
          theme={normalizePublicTheme(form.draft.theme)}
          showCredit={form.draft.showCredit}
          mail={<MailFrame draft={form.draft} />}
        />
        {/* Under the preview, which shows exactly what Save writes. */}
        <div className="hidden xl:block">{saveLine}</div>
      </div>
      <LeaveGuard
        where={t("admin.settings.parts.customization.title")}
        changes={form.leaveChanges}
        onSave={form.save}
        onDiscard={form.discard}
      />
    </div>
  );
}

/** Customization, under Look in the settings area: what every visitor sees, also in mails. */
export default function CustomizationPage() {
  const t = useTranslations();
  const { infoLoaded, isLoading, appName, refreshAppInfo } = useAppInfo();
  const area = useSettingsArea();
  // The public app info always has a name; none after loading means the request failed.
  const failed = infoLoaded && !isLoading && !appName;

  const renderBody = () => {
    if (failed) return <LoadError message={t("customization.calm.loadFailed")} onRetry={() => refreshAppInfo()} />;
    // The mail footer line comes with the other settings; the draft starts once both are in.
    if (!infoLoaded || area.isLoading) return <CustomizationSkeleton />;
    return <CustomizationForm />;
  };

  return (
    <>
      <PartHead part="customization" />
      {renderBody()}
    </>
  );
}
