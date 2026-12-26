"use client";

import { SubjectInsights } from "@/components/shared/SubjectInsights";
import { useListFilters } from "@/components/shared/useListFilters";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { formatPercent } from "@/lib/format";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StateBlocks";

export default function AnalysisPage() {
  const sp = useSearchParams();
  const studentId = sp.get("studentId") || "";

  const query = useQuery({
    queryKey: ["analysis", studentId || "self"],
    queryFn: async () => {
      const url = studentId
        ? `/api/v1/analysis?studentId=${encodeURIComponent(studentId)}`
        : "/api/v1/analysis";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data as {
        showInsights: boolean;
        student: { displayName: string; admissionNumber: string; grade: number } | null;
        overall: {
          earned: number;
          possible: number;
          percentage: number | null;
          scoredCount: number;
          absentCount: number;
        } | null;
        attendance: {
          present: number;
          late: number;
          absent: number;
          excused: number;
          rate: number | null;
        } | null;
        results: Array<{
          id: string;
          title: string;
          classTitle: string;
          subjectId: string;
          subjectName: string;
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

  const list = useListFilters(query.data?.results, "results", s => s.title + " " + s.localDate + " " + s.classTitle, {
    subjects: s => s.subjectName, results: s => s.resultState,
  });

  if (query.isLoading) return <LoadingState rows={3} />;
  if (query.isError || !query.data) {
    return (
      <ErrorState
        title="Report unavailable"
        message="Choose a student to view their report."
        onRetry={() => query.refetch()}
      />
    );
  }

  const { student, overall, attendance, results } = query.data;
  const chartData = [...list.items]
    .reverse()
    .filter((r) => r.percentage !== null)
    .map((r) => ({
      name: r.title,
      percentage: Number(r.percentage?.toFixed(1) ?? 0),
    }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={student ? student.displayName : "Progress"}
        subtitle={
          student ? `#${student.admissionNumber} • Grade ${student.grade}` : "Your published results"
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DataCard
          title="Overall score"
          highlight={
            <span className="text-[1.75rem] font-bold">
              {formatPercent(overall?.percentage)}
            </span>
          }
          meta={`${overall?.scoredCount ?? 0} scored • ${overall?.absentCount ?? 0} absent`}
        />
        <DataCard
          title="Attendance rate"
          highlight={
            <span className="text-[1.75rem] font-bold">
              {formatPercent(attendance?.rate)}
            </span>
          }
          meta={`Present: ${attendance?.present ?? 0} • Late: ${attendance?.late ?? 0} • Absent: ${attendance?.absent ?? 0}`}
        />
        <DataCard
          title="Points earned"
          highlight={
            <span className="text-[1.75rem] font-bold">
              {overall?.possible ? `${overall.earned} / ${overall.possible}` : "No data"}
            </span>
          }
          meta="Across published results in this scope"
        />
      </div>

      {query.data.showInsights && <SubjectInsights results={results} absent={overall?.absentCount ?? 0} />}
      {list.controls}
      {chartData.length > 0 && (
        <section className="rounded-[20px] border border-border bg-card p-5">
          <h2 className="mb-4 text-[1.25rem] font-semibold text-foreground">Score trend</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={14} />
                <YAxis domain={[0, 100]} stroke="var(--muted-foreground)" fontSize={14} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="percentage"
                  stroke="var(--chart-1)"
                  fill="var(--primary-soft)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-[1.25rem] font-semibold text-foreground">Published results</h2>
        {results.length === 0 ? (
          <EmptyState
            title="No published results yet"
            description="Results appear here once published."
            imageSrc="/images/lms/empty-checklist.png"
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
      </section>
    </div>
  );
}
