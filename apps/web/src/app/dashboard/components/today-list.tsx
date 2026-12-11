"use client";

import { useTranslations } from "next-intl";

import { eventLink } from "@/app/activity/lib/activity-events";
import { EventIcon } from "@/components/activity/event-icon";
import { useEventSentence } from "@/components/activity/use-event-sentence";
import { useEventText } from "@/components/activity/use-event-text";
import { ListRow, RowTime } from "@/components/calm/list-row";
import { SectionHeading } from "@/components/calm/section-heading";
import type { ActivityEvent } from "@/http/endpoints/activity";

/** What others did to your links today: opened, downloaded, sent, with who, where and when. */
export function TodayList({ events, selfName }: { events: ActivityEvent[] | null; selfName: string | null }) {
  const t = useTranslations("dashboard.overview");
  const sentence = useEventSentence(selfName);
  const text = useEventText();

  return (
    <section aria-labelledby="dashboard-today">
      <SectionHeading
        title={<span id="dashboard-today">{t("today")}</span>}
        href="/activity"
        linkLabel={t("allActivity")}
      />
      {events === null && <p className="border-t border-line py-4 text-[13px] text-ink-3">{t("todayError")}</p>}
      {events?.length === 0 && <p className="border-t border-line py-4 text-[13px] text-ink-3">{t("quietToday")}</p>}
      {events && events.length > 0 && (
        <div>
          {events.map((event) => {
            const { title, sub } = sentence(event);
            return (
              <ListRow
                key={event.id}
                icon={<EventIcon action={event.action} />}
                title={title}
                sub={sub}
                href={eventLink(event)}
                end={<RowTime dateTime={event.createdAt}>{text.time(event.createdAt)}</RowTime>}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
