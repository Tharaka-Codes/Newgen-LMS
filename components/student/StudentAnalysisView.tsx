"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { StudentPageTitle, StudentStatus, studentDate, studentPanel } from "./StudentUI";

interface ProgressData {
  score: number | null;
  stories: {
    subjects: { list: Array<{ name: string; average: number; count: number }> };
    attendance: { dots: Array<{ date: string; status: string }> };
  };
}

export function StudentAnalysisView() {
  const { user } = useAuth();
  const progress = useQuery({
    queryKey: ["student-analysis", user?.id],
    enabled: !!user?.id,
    queryFn: async ({ signal }): Promise<ProgressData> => {
      const response = await fetch("/api/v1/student/analysis", { signal });
      if (!response.ok) throw new Error("Couldn’t load your progress.");
      const result: { data: ProgressData } = await response.json();
      return result.data;
    },
  });
  const records = progress.data?.stories.attendance.dots.filter((record) => record.date !== "Past").slice().reverse() ?? [];

  return (
    <div className="print-page">
      <Link href="/marks" className="no-print mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-primary hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to marks
      </Link>
      <StudentPageTitle>My progress</StudentPageTitle>
      {progress.isPending ? <StudentStatus text="Loading your progress…" /> : progress.isError ? (
        <StudentStatus text="Couldn’t load your progress." retry={() => void progress.refetch()} />
      ) : (
        <div className="space-y-4 sm:space-y-5">
          <section className="rounded-2xl border bg-secondary p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div>
                <h2 className="font-semibold text-secondary-foreground">Progress score</h2>
                {progress.data.score === null ? (
                  <p className="mt-2 text-sm text-muted-foreground">Your score will show when there are enough results.</p>
                ) : <p className="mt-2 text-3xl font-bold text-primary">{progress.data.score}%</p>}
              </div>
              <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border bg-background px-3 text-sm font-semibold hover:bg-card">
                <Printer aria-hidden="true" className="size-4" /> Print
              </button>
            </div>
          </section>
          <div className="grid items-start gap-4 md:grid-cols-2 sm:gap-5">
            <section className={studentPanel}>
              <h2 className="mb-3 font-semibold">Subject results</h2>
              {progress.data.stories.subjects.list.length ? (
                <ul className="divide-y">
                  {progress.data.stories.subjects.list.map((subject) => (
                    <li key={subject.name} className="flex items-baseline justify-between gap-3 py-3 text-sm">
                      <span className="min-w-0 break-words">{subject.name}</span>
                      <span className="shrink-0 font-semibold text-primary">{subject.average}%</span>
                    </li>
                  ))}
                </ul>
              ) : <StudentStatus text="No subject results yet." />}
            </section>
            <section className={studentPanel}>
              <h2 className="mb-3 font-semibold">Recent attendance</h2>
              {records.length ? (
                <ul className="divide-y">
                  {records.map((record, index) => (
                    <li key={`${record.date}-${index}`} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                      <span>{studentDate(record.date)}</span>
                      <span className="font-medium text-muted-foreground capitalize">{record.status}</span>
                    </li>
                  ))}
                </ul>
              ) : <StudentStatus text="No attendance records yet." />}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
