"use client";

import { useFormatter, useTranslations } from "next-intl";

import { AdminHeading, Ledger } from "@/components/admin/parts";
import { PartsBar, SHADES, Swatch, type BarPart } from "@/components/admin/storage";
import type { UserOverview } from "@/http/endpoints/admin";
import { formatFileSize } from "@/utils/format-file-size";
import { useWhenText } from "../lib/use-when-text";

const size = (bytes: number) => (bytes > 0 ? formatFileSize(bytes) : "0 GB");

/** What a person keeps, split as on their own dashboard, against the limit that applies. */
export function storageParts(storage: UserOverview["storage"]): BarPart[] {
  const { usedBytes, sharedBytes, receivedBytes, limitBytes } = storage;
  const total = limitBytes && limitBytes > 0 ? Math.max(limitBytes, usedBytes) : usedBytes;
  const received = Math.min(receivedBytes, usedBytes);
  const shared = Math.min(sharedBytes, usedBytes - received);
  const own = Math.max(0, usedBytes - received - shared);
  const free = limitBytes ? Math.max(0, limitBytes - usedBytes) : 0;
  const percent = (bytes: number) => (total > 0 ? (bytes / total) * 100 : 0);

  return [
    { key: "own", label: "own", bytes: own, percent: percent(own), className: SHADES.own },
    { key: "shared", label: "shared", bytes: shared, percent: percent(shared), className: SHADES.shared },
    { key: "received", label: "received", bytes: received, percent: percent(received), className: SHADES.received },
    ...(limitBytes
      ? [{ key: "free", label: "free", bytes: free, percent: percent(free), className: SHADES.free }]
      : []),
  ];
}

export function UserAside({ overview }: { overview: UserOverview }) {
  const t = useTranslations();
  const format = useFormatter();
  const when = useWhenText();
  const { storage, counts, signIn, user } = overview;
  const parts = storageParts(storage);
  const used = size(storage.usedBytes);
  const limit = storage.limitBytes ? formatFileSize(storage.limitBytes) : null;

  return (
    <div className="grid gap-7">
      <section aria-labelledby="stored-heading">
        <AdminHeading id="stored-heading">{t("admin.users.detail.stored.title")}</AdminHeading>
        <p className="flex items-baseline gap-2">
          <b className="font-display text-[32px] font-bold leading-none tracking-[-0.02em]">{used}</b>
          {limit && <small className="text-[13px] text-ink-3">{t("admin.storage.of", { size: limit })}</small>}
        </p>
        <PartsBar
          parts={parts}
          label={
            limit ? t("admin.storage.usedOf", { used, size: limit }) : t("admin.users.detail.stored.noLimit", { used })
          }
        />
        <Ledger
          className="mt-2"
          rows={parts.map((part) => ({
            key: part.key,
            label: (
              <>
                <Swatch className={part.className} />
                {t(`admin.users.detail.stored.${part.key}`)}
              </>
            ),
            value: size(part.bytes),
          }))}
        />
      </section>
      <Ledger
        className="border-t border-line pt-3"
        rows={[
          {
            key: "files",
            label: t("admin.users.detail.stored.files"),
            value: t("admin.users.detail.stored.filesIn", { files: counts.files, folders: counts.folders }),
          },
          { key: "shares", label: t("admin.users.detail.stored.shares"), value: counts.openShares },
          {
            key: "receive",
            label: t("admin.users.detail.stored.receiveLinks"),
            value: t("admin.users.detail.stored.open", { count: counts.openReceiveLinks }),
          },
          { key: "secrets", label: t("admin.users.detail.stored.secrets"), value: counts.secrets },
        ]}
      />
      <Ledger
        className="border-t border-line pt-3"
        rows={[
          { key: "last", label: t("admin.users.detail.stored.lastSignIn"), value: when(signIn.lastSignInAt) },
          ...(signIn.lastSignInPlace
            ? [{ key: "from", label: t("admin.users.detail.stored.from"), value: signIn.lastSignInPlace }]
            : []),
          {
            key: "since",
            label: t("admin.users.detail.stored.since"),
            value: format.dateTime(new Date(user.createdAt), { day: "numeric", month: "short", year: "numeric" }),
          },
        ]}
      />
    </div>
  );
}
