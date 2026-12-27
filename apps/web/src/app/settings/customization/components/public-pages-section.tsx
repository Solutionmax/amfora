"use client";

import { useState } from "react";
import { IconLink, IconPhoto } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { RadioRows } from "@/components/admin/choices";
import { PUBLIC_THEMES, type PublicTheme } from "@/components/brand/public-theme";
import { LineList, LineRow } from "@/components/ui/line-list";
import { Switch } from "@/components/ui/switch";
import { useAppInfo } from "@/contexts/app-info-context";
import { removeBrandingImage, uploadBrandingImage, type BrandingImageKind } from "@/http/endpoints";
import { cn } from "@/lib/utils";
import type { CustomizationDraft } from "../hooks/use-customization-draft";
import { FormBlock } from "./form-block";
import { ImageUploadField } from "./image-upload-field";

/** A small drawing of each theme next to its name. */
function Thumb({ theme }: { theme: PublicTheme }) {
  const frame = "h-[42px] w-16 shrink-0 overflow-hidden rounded-md shadow-[inset_0_0_0_1px_var(--line)]";
  if (theme === "stage") {
    return (
      <span aria-hidden="true" className={cn(frame, "grid content-end gap-[3px] bg-[var(--accent-stage)] p-[5px]")}>
        <i className="h-1 w-[70%] rounded-[2px] bg-white/75" />
        <i className="h-1 w-[45%] rounded-[2px] bg-white/45" />
      </span>
    );
  }
  if (theme === "workbench") {
    return (
      <span
        aria-hidden="true"
        className={cn(frame, "grid grid-cols-2 bg-[linear-gradient(90deg,#efe7da_50%,#fff_50%)] p-[5px]")}
      >
        <i />
        <i className="ml-1 h-[18px] rounded-[2px] bg-line" />
      </span>
    );
  }
  if (theme === "paper") {
    return (
      <span aria-hidden="true" className={cn(frame, "relative bg-[#faf7f2]")}>
        <i className="absolute left-[14px] top-[9px] h-[26px] w-5 -rotate-6 rounded-[1px] bg-white shadow-[0_0_0_1px_var(--line)]" />
        <i className="absolute left-[30px] top-[8px] h-[26px] w-5 rotate-3 rounded-[1px] bg-white shadow-[0_0_0_1px_var(--line),0_4px_6px_-3px_rgba(14,32,54,.4)]" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={cn(frame, "grid place-items-center bg-[#f6f4ef]")}>
      <i className="h-[22px] w-[26px] rounded-[2px] bg-white shadow-[0_0_0_1px_var(--line)]" />
    </span>
  );
}

/**
 * Sign in, download and receive pages: the theme as three quiet rows, the cover and link preview
 * images (saved at once) and the credit line (saved with the bar).
 */
export function PublicPagesSection({
  draft,
  update,
  hasBrandpack,
}: Pick<CustomizationDraft, "draft" | "update" | "hasBrandpack">) {
  const t = useTranslations();
  const { appShareCover, appLinkPreview, refreshAppInfo } = useAppInfo();
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await refreshAppInfo();
      toast.success(t("customization.v2.saved"));
    } catch (error: any) {
      toast.error(error?.response?.data?.error || t("customization.v2.saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  const labels = {
    upload: t("customization.calm.upload"),
    replace: t("customization.v2.downloadPage.replace"),
    remove: t("customization.v2.downloadPage.remove"),
  };

  const imageRow = (kind: BrandingImageKind, info: { version: string } | null, key: "cover" | "linkPreview") => (
    <ImageUploadField
      icon={key === "cover" ? <IconPhoto /> : <IconLink />}
      label={t(`customization.calm.${key}`)}
      hint={t(`customization.calm.${key}Hint`)}
      src={info ? `/api/app/${kind}?v=${encodeURIComponent(info.version)}` : null}
      disabled={busy}
      onUpload={(file) => run(() => uploadBrandingImage(kind, file))}
      onRemove={() => run(() => removeBrandingImage(kind))}
      labels={labels}
    />
  );

  const theme: PublicTheme = (PUBLIC_THEMES as readonly string[]).includes(draft.theme)
    ? (draft.theme as PublicTheme)
    : PUBLIC_THEMES[0];

  return (
    <FormBlock title={t("admin.customization.public.title")} description={t("admin.customization.public.description")}>
      <RadioRows
        label={t("customization.v2.theme.title")}
        value={theme}
        onChange={(next) => update("theme", next)}
        choices={PUBLIC_THEMES.map((option) => ({
          value: option,
          title: t(`customization.v2.theme.${option}`),
          sub: t(`customization.v2.theme.${option}Hint`),
          extra: <Thumb theme={option} />,
        }))}
      />
      <LineList className="-mb-3 -mt-1 min-w-0">
        {imageRow("share-cover", appShareCover, "cover")}
        {imageRow("link-preview", appLinkPreview, "linkPreview")}
        <LineRow
          title={<label htmlFor="show-credit">{t("customization.v2.pack.credit")}</label>}
          sub={hasBrandpack ? t("customization.calm.creditHint") : t("customization.calm.creditLocked")}
        >
          <Switch
            id="show-credit"
            checked={draft.showCredit}
            disabled={!hasBrandpack}
            onCheckedChange={(show) => update("showCredit", show)}
          />
        </LineRow>
      </LineList>
    </FormBlock>
  );
}
