"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Cup } from "@/components/shared/StudyCup";
import { duration, trophies } from "@/lib/study-progress";

export function StudySummary() {
  const { data, isError } = useQuery({
    queryKey: ["self-studies", "today"],
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/v1/self-studies?summary=today", { signal, cache: "no-store" });
      if (!response.ok) throw new Error("Could not load study progress.");
      return (await response.json()).data as { minutes: number; goal: number | null };
    },
  });
  const earned = trophies.filter(t => data && data.minutes >= t.target);
  const percent = data?.goal ? Math.min(100, Math.floor(data.minutes * 100 / data.goal)) : 0;
  return (
    <Link href="/self-studies" className="block rounded-3xl border bg-card p-5 hover:border-primary focus-visible:ring-2 focus-visible:ring-primary">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Self studies</h2>
        <span className="font-semibold text-primary">Open →</span>
      </div>
      {!data ? <p className="text-muted-foreground">{isError ? "Open to check your progress." : "Loading progress…"}</p> :
        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1 sm:max-w-md">
            <p className="font-medium">Today · {duration(data.minutes)}{data.goal ? " of " + duration(data.goal) : ""}</p>
            {data.goal ? <div className="flex items-center gap-3">
              <div role="progressbar" aria-label="Daily study goal" aria-valuenow={percent} className="h-3 flex-1 overflow-hidden rounded-full bg-primary-soft">
                <div className="h-full rounded-full bg-primary" style={{ width: percent + "%" }} />
              </div>
              <strong className="text-primary">{percent}%</strong>
            </div> : <span className="text-primary">Set a daily goal</span>}
          </div>
          <div>
            <p className="text-sm font-medium text-muted-foreground">Today’s trophies · {earned.length}/{trophies.length}</p>
            {earned.length ? <div className="flex gap-2">{earned.map(t =>
              <span key={t.metal} role="img" aria-label={t.name} title={t.name} className="size-11"><Cup metal={t.metal} /></span>)}</div>
              : <p>{duration(trophies[0].target - data.minutes)} to your first trophy</p>}
          </div>
        </div>}
    </Link>
  );
}
