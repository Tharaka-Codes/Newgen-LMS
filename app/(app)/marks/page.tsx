"use client";

import { useListFilters } from "@/components/shared/useListFilters";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StateBlocks";

export default function MarksPage() {
  const assessmentId = useSearchParams().get("assessmentId");
  const query = useQuery({
    queryKey: ["student-analysis-self"],
    queryFn: async () => {
      const res = await fetch("/api/v1/analysis");
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data as {
        overall: { percentage: number | null; scoredCount: number; absentCount: number } | null;
        results: Array<{
          id: string;
          assessmentId: string;
          title: string;
          classTitle: string;
          localDate: string;
          score: number | null;
          maxMarks: number;
          percentage: number | null;
          grade: string;
          resultState: string;
        }>;
      };
    },
  });

  const results = query.data?.results.filter(r => !assessmentId || r.assessmentId === assessmentId) ?? [];
  const list = useListFilters(results, "marks", s => s.title + " " + s.localDate + " " + s.grade, {
    classes: s => s.classTitle, results: s => s.resultState,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Marks"
        action={
          <ActionButton intent="neutral" asChild>
            {assessmentId ? <Link href="/marks">All marks</Link> : <Link href="/analysis">Full progress</Link>}
          </ActionButton>
        }
      />
      {list.controls}

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}

      {query.data && results.length === 0 && (
        <EmptyState
          title="No published marks yet"
          description="Published results from your classes will appear here."
          imageSrc="/images/lms/empty-checklist.png"
        />
      )}

      {query.data && results.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.items.map((r) => (
            <DataCard
              key={r.id}
              title={r.title}
              meta={`${r.classTitle} • ${r.localDate}`}
              highlight={
                r.resultState === "scored" && r.score !== null
                  ? `${r.score}/${r.maxMarks} (${r.percentage?.toFixed(1)}%)`
                  : r.resultState
              }
              status={r.grade ? <StatusText tone="success">Grade {r.grade}</StatusText> : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}
