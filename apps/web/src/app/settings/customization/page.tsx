"use client";

import { useTranslations } from "next-intl";

import { LoadError } from "@/app/settings/components/load-error";
import { PartHead } from "@/app/settings/components/part-head";
import { useSettingsArea } from "@/app/settings/components/settings-context";
import { normalizePublicTheme } from "@/components/brand/public-theme";
import { SaveBar } from "@/components/ui/save-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppInfo } from "@/contexts/app-info-context";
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
  const form = useCustomizationDraft();

  return (
    <div className={LAYOUT}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          form.save();
        }}
        className="min-w-0"
      >
        <BrandSection draft={form.draft} update={form.update} />
        <AppearanceSection draft={form.draft} update={form.update} />
        <PublicPagesSection draft={form.draft} update={form.update} hasBrandpack={form.hasBrandpack} />
        <EmailsSection draft={form.draft} update={form.update} />
        <BrandpackSection draft={form.draft} update={form.update} hasBrandpack={form.hasBrandpack} />
      </form>
      <div className="xl:sticky xl:top-8">
        <PreviewPanel
          name={form.draft.name}
          description={form.draft.description}
          theme={normalizePublicTheme(form.draft.theme)}
          showCredit={form.draft.showCredit}
          mail={<MailFrame draft={form.draft} />}
        />
      </div>
      <SaveBar visible={form.dirty} saving={form.saving} onDiscard={form.discard} onSave={form.save} />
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
