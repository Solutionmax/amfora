"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconChevronRight, IconKey, IconLock, IconMail, IconRefresh, IconWebhook } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

import { AdminHeading, CalmNote, GroupLabel } from "@/components/admin/parts";
import { Button } from "@/components/ui/button";
import { LineList, LineRow } from "@/components/ui/line-list";
import { useAppInfo } from "@/contexts/app-info-context";
import { useUpdateStatus } from "@/hooks/use-update-status";
import { getAllProviders } from "@/http/endpoints";
import { listAdminUsers } from "@/http/endpoints/admin";
import { cn } from "@/lib/utils";
import { PartHead, PartLoadError, PartLoading } from "./components/part-head";
import { useSettingsArea } from "./components/settings-context";
import { FindSetting, PART_ICONS } from "./components/settings-rail";
import { LEGACY_HASHES, partHref, PARTS, RAIL_SECTIONS, type PartId } from "./constants";
import { overviewLines, partSummary, type OverviewFacts, type OverviewLine, type Phrase } from "./overview";

const LINE_ICONS: Record<string, typeof IconKey> = {
  update: IconRefresh,
  twoStep: IconLock,
  emailOff: IconMail,
  anonymousSecrets: IconKey,
  emailOn: IconMail,
  webhook: IconWebhook,
};

/** People and providers for the lines on the overview. Without them those lines simply wait. */
function useOverviewExtras() {
  const [withoutSecondStep, setWithoutSecondStep] = useState<number | null>(null);
  const [providers, setProviders] = useState<OverviewFacts["providers"]>(null);

  useEffect(() => {
    let cancelled = false;
    listAdminUsers()
      .then(({ data }) => {
        if (!cancelled) setWithoutSecondStep(data.filter((user) => user.isActive && !user.twoFactorEnabled).length);
      })
      .catch(() => undefined);
    getAllProviders()
      .then(({ data }) => {
        if (cancelled || !data.success) return;
        setProviders(
          (data.data as { displayName: string; enabled: boolean }[]).map((provider) => ({
            name: provider.displayName,
            enabled: provider.enabled,
          }))
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return { withoutSecondStep, providers };
}

function Overview() {
  const t = useTranslations();
  const router = useRouter();
  const area = useSettingsArea();
  const status = useUpdateStatus((store) => store.status);
  const { appPublicTheme, appPrimaryColor } = useAppInfo();
  const extras = useOverviewExtras();

  // The old page kept its tab after a # in the address; those links still land on the right part.
  useEffect(() => {
    const part = LEGACY_HASHES[window.location.hash.slice(1)];
    if (part) router.replace(partHref(part));
  }, [router]);

  const facts: OverviewFacts = useMemo(
    () => ({
      configs: area.values,
      update: status
        ? { available: !!status.updateAvailable, current: status.currentVersion, latest: status.latestVersion }
        : null,
      ...extras,
    }),
    [area.values, status, extras]
  );
  const { look, know } = useMemo(() => overviewLines(facts), [facts]);

  if (area.error && area.configs.length === 0) return <PartLoadError part="overview" />;
  if (area.isLoading) return <PartLoading part="overview" />;

  const say = (phrase: Phrase) =>
    t(phrase.key.startsWith("customization.") ? phrase.key : `admin.settings.${phrase.key}`, phrase.params);
  const summary = (part: PartId) =>
    partSummary(part, { ...facts, theme: appPublicTheme || "stage", color: appPrimaryColor });
  const open = (line: OverviewLine) => t("admin.settings.open", { part: t(`admin.settings.parts.${line.part}.title`) });

  const lineRow = (line: OverviewLine, asButton: boolean) => {
    const Icon = LINE_ICONS[line.id] ?? IconChevronRight;
    return (
      <LineRow
        key={line.id}
        icon={<Icon strokeWidth={1.8} />}
        title={<span className="block whitespace-normal text-[14px]">{say(line.title)}</span>}
        sub={say(line.sub)}
        className="min-h-[58px] py-2.5"
      >
        {asButton ? (
          <Button asChild variant="outline" size="sm">
            <Link href={partHref(line.part)}>{open(line)}</Link>
          </Button>
        ) : (
          <Link href={partHref(line.part)} className="text-[13px] font-semibold text-primary hover:underline">
            {open(line)}
          </Link>
        )}
      </LineRow>
    );
  };

  const glance = (
    <div className="flex flex-col">
      {PARTS.map((part) => {
        const { value, note } = summary(part.id);
        return (
          <Link
            key={part.id}
            href={partHref(part.id)}
            className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-lg border-t border-line px-2 py-2.5 transition-colors first:border-t-0 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
          >
            <span className="text-[13px] font-medium text-ink-2">{t(`admin.settings.parts.${part.id}.title`)}</span>
            <b className="row-span-2 self-center text-right text-[13.5px] font-semibold">{say(value)}</b>
            <small className="truncate text-[12.5px] text-ink-3">{note ? say(note) : ""}</small>
          </Link>
        );
      })}
    </div>
  );

  // On a phone: one list of every part with how it stands, by section.
  const phoneList = RAIL_SECTIONS.map((section) => (
    <div key={section} className="mt-6 first:mt-0">
      <GroupLabel>{t(`admin.settings.sections.${section}`)}</GroupLabel>
      <div className="flex flex-col [&>a+a]:border-t [&>a+a]:border-line">
        {PARTS.filter((part) => part.section === section).map((part) => {
          const Icon = PART_ICONS[part.id];
          return (
            <Link key={part.id} href={partHref(part.id)} className="flex h-[50px] items-center gap-3">
              <Icon className="size-[17px] shrink-0 text-ink-icon" strokeWidth={1.8} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                {t(`admin.settings.parts.${part.id}.title`)}
              </span>
              <span className="max-w-[45%] truncate text-[13px] text-ink-3">{say(summary(part.id).value)}</span>
              <IconChevronRight className="size-4 shrink-0 text-ink-icon" aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </div>
  ));

  return (
    <>
      <div className="hidden lg:block">
        <PartHead part="overview" />
      </div>
      <FindSetting className="mb-6 lg:hidden [&_label]:h-[42px]" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_292px] lg:gap-0">
        <section aria-labelledby="look-heading" className="min-w-0 lg:pr-10">
          <AdminHeading id="look-heading">{t("admin.settings.toLookAt")}</AdminHeading>
          {look.length > 0 ? (
            <LineList top>{look.map((line) => lineRow(line, true))}</LineList>
          ) : (
            <p className="border-t border-line py-4 text-[13px] text-ink-3">{t("admin.settings.nothingToLookAt")}</p>
          )}
          <div className={cn("mt-[30px]", know.length === 0 && "hidden")}>
            <AdminHeading>{t("admin.settings.goodToKnow")}</AdminHeading>
            <LineList top>{know.map((line) => lineRow(line, false))}</LineList>
          </div>
          <CalmNote>{t("admin.settings.lineGoesAway")}</CalmNote>
        </section>
        <section aria-labelledby="every-part-heading" className="hidden border-l border-line pl-8 lg:block">
          <AdminHeading id="every-part-heading">{t("admin.settings.everyPart")}</AdminHeading>
          {glance}
        </section>
        <div className="lg:hidden">{phoneList}</div>
      </div>
    </>
  );
}

export default function SettingsOverviewPage() {
  return <Overview />;
}
