"use client";

import { useTranslations } from "next-intl";

import { actionKey, parseOpening } from "@/app/activity/lib/activity-events";
import { useEventText } from "@/components/activity/use-event-text";
import type { ActivityEvent } from "@/http/endpoints/activity";
import { formatFileSize } from "@/utils/format-file-size";

export interface EventSentence {
  /** What happened, as one sentence: "Q4 report.pdf was downloaded". */
  title: string;
  /** With whom, where, and from what: "A visitor in Amsterdam, Netherlands · from Q4 report". */
  sub: string;
}

const SEPARATOR = " · ";

/**
 * The words for one line of the activity log, as on the dashboard: a sentence, then who and where.
 * `selfName` is the reader's own name, so their own actions read "You made the share ...".
 */
export function useEventSentence(selfName?: string | null) {
  const t = useTranslations("activity");
  const text = useEventText();

  const whoAndWhere = (event: ActivityEvent): string => {
    const who = event.actorName ?? t("sentences.visitor");
    return event.place ? t("sentences.whoIn", { who, place: text.place(event) }) : who;
  };

  const sub = (event: ActivityEvent): string => {
    const subject = text.subject(event);
    const place = event.place ? text.place(event) : null;
    const parts: (string | null)[] = (() => {
      switch (event.action) {
        case "share.downloaded":
          return [whoAndWhere(event), event.detail ? t("sentences.from", { share: subject }) : null];
        case "share.opened":
        case "share.password_failed":
          return [whoAndWhere(event)];
        case "secret.opened": {
          const opening = parseOpening(event.detail);
          return [opening ? t("sentences.opening", opening) : null, whoAndWhere(event)];
        }
        case "receive.files_received": {
          const bytes = Number(event.detail);
          return [subject, event.detail && Number.isFinite(bytes) ? formatFileSize(bytes) : null, place];
        }
        case "account.signed_in":
          return [event.detail === "passkey" ? t("sentences.withPasskey") : null, place];
        case "account.sign_in_failed":
          return [text.detail(event), whoAndWhere(event)];
        case "file.infected":
          return [event.detail, place];
        default:
          return [place];
      }
    })();
    return parts.filter((part): part is string => Boolean(part)).join(SEPARATOR);
  };

  const title = (event: ActivityEvent): string => {
    const key = `sentences.${actionKey(event.action)}`;
    if (!t.has(key)) return [text.title(event), text.subject(event)].join(SEPARATOR);
    const self = Boolean(selfName && event.actorName === selfName);
    return t(key, {
      subject: text.subject(event),
      file: event.detail ?? text.subject(event),
      actor: event.actorName ?? t("sentences.someone"),
      self: String(self),
      count: event.amount ?? 1,
    });
  };

  return (event: ActivityEvent): EventSentence => ({ title: title(event), sub: sub(event) });
}
