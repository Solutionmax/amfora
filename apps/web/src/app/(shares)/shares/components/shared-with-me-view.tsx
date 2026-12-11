"use client";

import { useCallback, useEffect, useState } from "react";
import { IconExternalLink, IconUsersGroup } from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";

import { LoadError } from "@/app/settings/components/load-error";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LineList, LineRow } from "@/components/ui/line-list";
import { Skeleton } from "@/components/ui/skeleton";
import { listSharedWithMe, type SharedWithMe } from "@/http/endpoints";

/** Shares of other people that are limited to a group the user is in. Loaded once, for the count and the list. */
export function useSharedWithMe() {
  const [shares, setShares] = useState<SharedWithMe[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const { data } = await listSharedWithMe();
      setShares(data.shares);
    } catch (error) {
      console.error("Error loading shared with me:", error);
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { shares, isLoading, loadError, load };
}

/** Read only: the list of shares shared with the user, each with Open. */
export function SharedWithMeView({ shares, isLoading, loadError, load }: ReturnType<typeof useSharedWithMe>) {
  const t = useTranslations();
  const format = useFormatter();

  const body = isLoading ? (
    <div aria-busy="true" className="grid gap-3 py-4">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  ) : loadError ? (
    <div className="py-4">
      <LoadError message={t("groups.sharedWithMe.loadFailed")} onRetry={load} />
    </div>
  ) : shares.length === 0 ? (
    <EmptyState
      icon={<IconUsersGroup />}
      title={t("groups.sharedWithMe.empty.title")}
      description={t("groups.sharedWithMe.empty.text")}
    />
  ) : (
    <LineList className="max-w-[820px]">
      {shares.map((share) => {
        const owner = share.owner ? `${share.owner.firstName} ${share.owner.lastName}`.trim() : "";
        const ends = share.expiration
          ? t("groups.sharedWithMe.ends", {
              date: format.dateTime(new Date(share.expiration), { dateStyle: "medium" }),
            })
          : t("groups.sharedWithMe.neverEnds");
        return (
          <LineRow
            key={share.id}
            icon={<IconUsersGroup aria-hidden="true" />}
            title={share.name || t("shares.calm.untitled")}
            sub={[owner && t("groups.sharedWithMe.from", { name: owner }), share.group.name, ends]
              .filter(Boolean)
              .join(" · ")}
          >
            <Button asChild variant="outline" size="sm">
              <a href={`/s/${encodeURIComponent(share.alias)}`}>
                <IconExternalLink aria-hidden="true" />
                {t("groups.sharedWithMe.open")}
                <span className="sr-only"> {share.name ?? ""}</span>
              </a>
            </Button>
          </LineRow>
        );
      })}
    </LineList>
  );

  return (
    <>
      <p className="mb-2 text-[13px] text-ink-3">{t("groups.sharedWithMe.intro")}</p>
      {body}
    </>
  );
}
