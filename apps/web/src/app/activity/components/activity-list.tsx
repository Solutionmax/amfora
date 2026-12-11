"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";

import { EventIcon } from "@/components/activity/event-icon";
import { useEventSentence } from "@/components/activity/use-event-sentence";
import { useEventText } from "@/components/activity/use-event-text";
import { ListRow, RowTime } from "@/components/calm/list-row";
import { DayHeading } from "@/components/calm/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/auth-context";
import type { ActivityEvent } from "@/http/endpoints/activity";
import { eventLink, groupByDay } from "../lib/activity-events";

/** The log per day, each line as on the dashboard: what happened, then who, where and when. */
export function ActivityList({ events }: { events: ActivityEvent[] }) {
  const t = useTranslations("activity");
  const text = useEventText();
  const { user } = useAuth();
  const sentence = useEventSentence(user ? `${user.firstName} ${user.lastName}`.trim() : null);
  const days = useMemo(() => groupByDay(events, new Date()), [events]);

  return (
    <>
      {days.map((day) => (
        <section key={day.key} aria-labelledby={`day-${day.key}`} className="mt-[26px] first:mt-0">
          <DayHeading>
            <span id={`day-${day.key}`}>
              {text.day(day.date)} · {t("eventCount", { count: day.events.length })}
            </span>
          </DayHeading>
          <div>
            {day.events.map((event) => {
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
        </section>
      ))}
    </>
  );
}

export function ActivityRowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true">
      <Skeleton className="mb-3 h-3 w-24" />
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex h-[61px] items-center gap-3.5 border-t border-line">
          <Skeleton className="size-[17px] rounded-[5px]" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
          <Skeleton className="h-3 w-10" />
        </div>
      ))}
    </div>
  );
}
