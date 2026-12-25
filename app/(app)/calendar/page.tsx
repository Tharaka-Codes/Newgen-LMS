"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { DAYS_OF_WEEK, formatTimeRange } from "@/lib/format";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader } from "@/components/shared/DataCard";
import { EmptyState, LoadingState } from "@/components/shared/StateBlocks";

export default function CalendarPage() {
  const query = useQuery({
    queryKey: ["classes"],
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      const json = await res.json();
      return (json.data?.classes ?? []) as Array<{
        id: string;
        slug: string;
        title: string;
        schedule: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
      }>;
    },
  });

  const agenda: Array<{
    dayOfWeek: number;
    dayName: string;
    time: string;
    title: string;
    slug: string;
    classId: string;
  }> = [];

  for (const c of query.data ?? []) {
    for (const s of c.schedule) {
      agenda.push({
        dayOfWeek: s.dayOfWeek === 0 ? 7 : s.dayOfWeek,
        dayName: DAYS_OF_WEEK[s.dayOfWeek] ?? "Day",
        time: formatTimeRange(s.startTime, s.endTime),
        title: c.title,
        slug: c.slug,
        classId: c.id,
      });
    }
  }
  agenda.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.time.localeCompare(b.time));

  return (
    <div className="space-y-6">
      <PageHeader title="Calendar" subtitle="Weekly class agenda" />
      {query.isLoading && <LoadingState rows={3} />}
      {!query.isLoading && agenda.length === 0 && (
        <EmptyState title="No scheduled classes yet" imageSrc="/images/lms/empty-books.png" />
      )}
      {agenda.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {agenda.map((item, idx) => (
            <DataCard
              key={`${item.classId}-${idx}`}
              title={item.title}
              meta={`${item.dayName} • ${item.time}`}
              actions={
                <ActionButton intent="neutral" asChild>
                  <Link href={`/classes/${item.slug}`}>Open class</Link>
                </ActionButton>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
