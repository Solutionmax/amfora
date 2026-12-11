"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { IconArrowLeft, IconKey, IconTrash } from "@tabler/icons-react";
import { useFormatter, useTranslations } from "next-intl";

import { ConfirmDialog } from "@/app/(shares)/shares/components/confirm-dialog";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { Columns } from "@/components/calm/columns";
import { Cell, DataRow, DataTable, DataTableHead, HeadCell, NameCell, RowActions } from "@/components/calm/data-table";
import { FilterTabs } from "@/components/calm/filter-tabs";
import { TextButton } from "@/components/calm/section-heading";
import { InlineError } from "@/components/files/inline-error";
import { ItemMenu } from "@/components/files/item-menu";
import { FileManagerLayout } from "@/components/layout/file-manager-layout";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { Secret } from "@/http/endpoints/secrets";
import { NewSecretForm } from "./components/new-secret-form";
import { SecretDetail } from "./components/secret-detail";
import { useSecrets } from "./hooks/use-secrets";
import { filterSecrets, SECRET_FILTERS, type SecretFilter } from "./lib/secret-options";

const COLUMNS =
  "[--secret-cols:minmax(0,1fr)_36px] sm:[--secret-cols:minmax(0,1fr)_84px_64px_92px_36px] xl:[--secret-cols:minmax(0,1fr)_96px_72px_100px_36px]";

const isToday = (value: string, now: Date) => new Date(value).toDateString() === now.toDateString();

/** The secrets in a list; beside it the form for a new one, or the one chosen from the list (?id=). */
function SecretsView() {
  const t = useTranslations("secrets");
  const format = useFormatter();
  const router = useRouter();
  const selectedId = useSearchParams().get("id");
  const { secrets, limits, isLoading, loadError, isBusy, fresh, load, create, remove } = useSecrets();
  const [filter, setFilter] = useState<SecretFilter>("all");
  const [toDelete, setToDelete] = useState<Secret | null>(null);

  const visible = useMemo(() => filterSecrets(secrets, filter), [secrets, filter]);
  const shown = selectedId ? (secrets.find((secret) => secret.id === selectedId) ?? null) : null;
  const now = new Date();
  const day = (value: string) => format.dateTime(new Date(value), { day: "numeric", month: "short" });

  const select = (id: string) => router.push(`/secrets?id=${encodeURIComponent(id)}`);
  const showForm = () => router.push("/secrets");

  const renderList = () => {
    if (isLoading)
      return (
        <div aria-busy="true" className="grid gap-5 pt-4">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-9 w-full" />
          ))}
        </div>
      );
    if (loadError) return <InlineError message={t("loadError")} onRetry={() => void load()} />;
    if (secrets.length === 0)
      return (
        <EmptyState className="py-10" icon={<IconKey />} title={t("emptyTitle")} description={t("emptyDescription")} />
      );
    if (visible.length === 0) return <EmptyState className="py-10" title={t("noResults")} />;

    return (
      <DataTable columns="var(--secret-cols)" label={t("pageTitle")} className={COLUMNS}>
        <DataTableHead className="max-sm:hidden">
          <HeadCell>{t("columns.label")}</HeadCell>
          <HeadCell>{t("facts.status")}</HeadCell>
          <HeadCell>{t("facts.opened")}</HeadCell>
          <HeadCell>{t("facts.expires")}</HeadCell>
          <HeadCell sr>{t("columns.actions")}</HeadCell>
        </DataTableHead>
        {visible.map((secret) => {
          const name = secret.label || t("untitled");
          const isWaiting = secret.status === "waiting";
          const made = isToday(secret.createdAt, now) ? t("madeToday") : t("madeOn", { date: day(secret.createdAt) });
          const kind = secret.hasPassphrase ? t("passphraseTag") : t("linkOnlyTag");
          const expires = isWaiting ? day(secret.expiresAt) : t("gone", { date: day(secret.expiresAt) });
          const opened = t("opensOf", { opens: secret.opens, max: secret.maxOpens });
          return (
            <DataRow
              key={secret.id}
              active={secret.id === selectedId}
              dim={!isWaiting}
              onOpen={() => select(secret.id)}
              openLabel={name}
            >
              <NameCell
                icon={<IconKey />}
                title={name}
                sub={
                  <>
                    <span className="max-sm:hidden">
                      {kind} · {made}
                    </span>
                    <span className="sm:hidden">
                      {t(`status.${secret.status}`)} · {opened} · {expires}
                    </span>
                  </>
                }
              />
              <Cell className="max-sm:hidden">{t(`status.${secret.status}`)}</Cell>
              <Cell className="max-sm:hidden">{opened}</Cell>
              <Cell quiet className="max-sm:hidden">
                {expires}
              </Cell>
              <RowActions>
                <ItemMenu
                  label={t("moreActionsFor", { name })}
                  entries={[
                    {
                      key: "delete",
                      label: isWaiting ? t("delete") : t("deleteRecord"),
                      icon: IconTrash,
                      onSelect: () => setToDelete(secret),
                      destructive: true,
                    },
                  ]}
                />
              </RowActions>
            </DataRow>
          );
        })}
      </DataTable>
    );
  };

  const side = shown ? (
    <>
      <TextButton onClick={showForm} className="mb-4 inline-flex items-center gap-1.5 lg:hidden">
        <IconArrowLeft className="size-4" />
        {t("pageTitle")}
      </TextButton>
      <SecretDetail
        secret={shown}
        freshLink={fresh?.id === shown.id ? fresh.link : null}
        onDelete={setToDelete}
        onNew={showForm}
      />
    </>
  ) : limits ? (
    <NewSecretForm
      limits={limits}
      isBusy={isBusy}
      onCreate={async (draft) => {
        const id = await create(draft);
        if (id) select(id);
        return id !== null;
      }}
    />
  ) : (
    <Skeleton aria-hidden className="h-72 w-full" />
  );

  return (
    <FileManagerLayout variant="wide" title={t("pageTitle")} subline={t("emptyDescription")}>
      <Columns
        asideWidth={320}
        phone={shown ? "aside" : undefined}
        main={
          <>
            <FilterTabs
              className="mb-4"
              label={t("filterLabel")}
              value={filter}
              onChange={setFilter}
              tabs={SECRET_FILTERS.map((key) => ({
                id: key,
                label: t(`filters.${key}`),
                count: isLoading ? undefined : filterSecrets(secrets, key).length,
              }))}
            />
            {renderList()}
          </>
        }
        aside={side}
      />

      <ConfirmDialog
        open={toDelete !== null}
        title={t("deleteTitle")}
        description={t("deleteText")}
        confirmLabel={t("deleteConfirm")}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          const wasSelected = toDelete.id === selectedId;
          if (await remove(toDelete.id)) {
            setToDelete(null);
            if (wasSelected) router.replace("/secrets");
          }
        }}
      />
    </FileManagerLayout>
  );
}

export default function SecretsPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={null}>
        <SecretsView />
      </Suspense>
    </ProtectedRoute>
  );
}
