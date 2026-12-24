"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { AreaTrendChart } from "@/components/charts/AreaTrendChart";
import { SubjectBarChart } from "@/components/charts/SubjectBarChart";

interface Report {
  student: { id: string; name: string; username: string; grade: string; admissionNo: string };
  score: number | null;
  scoreBreakdown: { marksScore: number | null; attendanceScore: number | null };
  explanation?: {
    overallSummary?: string;
    strengths?: string[];
    weaknesses?: string[];
    recommendations?: string[];
  };
  subjectComparison?: Array<{ subject: string; average: number; count: number }>;
  trendData?: Array<{ period: string; score: number; marks?: number; attendance?: number }>;
}

const panel = "min-w-0 rounded-2xl border bg-background p-4 sm:p-5";
const field = "min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm";
const percent = (value?: number | null) => typeof value === "number" ? `${value}%` : "—";

export function StudentReportView() {
  const requestedId = useSearchParams().get("studentId") || "";
  return <ReportContent key={requestedId} requestedId={requestedId} />;
}

function ReportContent({ requestedId }: { requestedId: string }) {
  const { user, hasPermission } = useAuth();
  const [selectedId, setSelectedId] = useState(requestedId);
  const [classId, setClassId] = useState("");
  const [group, setGroup] = useState("");
  const [search, setSearch] = useState("");
  const canList = hasPermission("students.view");
  const classes = useQuery<{ data: Array<{ id: string; name: string }> }>({
    queryKey: ["report-classes", user?.id, user?.centerId],
    enabled: canList && hasPermission("classes.view"),
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/v1/classes", { signal });
      if (!response.ok) throw new Error("Couldn’t load classes.");
      return response.json();
    },
  });
  const list = useQuery<{ data: Array<{ id: string; name: string; username: string }> }>({
    queryKey: ["report-students", user?.id, user?.centerId, classId, group, search],
    enabled: canList,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: "150" });
      if (classId) params.set("classId", classId);
      if (group) params.set("group", group);
      if (search.trim()) params.set("search", search.trim());
      const response = await fetch(`/api/v1/students?${params}`, { signal });
      if (!response.ok) throw new Error("Couldn’t load students.");
      return response.json();
    },
  });
  const students = list.data?.data || [];
  const active = selectedId || students[0]?.id || "";
  const report = useQuery<{ data: Report }>({
    queryKey: ["student-report", user?.id, user?.centerId, active],
    enabled: !!active,
    retry: (count, error) => count < 1 && error.message === "Couldn’t load this report.",
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/v1/analysis/student/${encodeURIComponent(active)}`, { signal });
      if (response.status === 403) throw new Error("You don’t have access to this report.");
      if (response.status === 404) throw new Error("This student could not be found.");
      if (!response.ok) throw new Error("Couldn’t load this report.");
      return response.json();
    },
  });
  const result = report.data?.data;
  const directStudent = result?.student;
  const notes = [
    { title: "Strengths", rows: result?.explanation?.strengths },
    { title: "Needs help", rows: result?.explanation?.weaknesses },
    { title: "Next steps", rows: result?.explanation?.recommendations },
  ].filter(({ rows }) => rows?.length);

  return (
    <div className="print-page space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">Student report</h1>
        {result && <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border bg-background px-3 text-sm font-semibold hover:bg-card"><Printer aria-hidden="true" className="size-4" /> Print</button>}
      </div>

      {result && (
        <section aria-labelledby="report-student" className="rounded-3xl border bg-secondary p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 id="report-student" className="text-xl font-bold break-words sm:text-2xl">{result.student.name}</h2>
              <p className="mt-1 text-sm break-words text-muted-foreground">{[result.student.grade, result.student.admissionNo].filter(Boolean).join(" · ")}</p>
            </div>
            {canList && result.student.username && <Link className="inline-flex min-h-11 items-center rounded-xl border bg-background px-3 text-sm font-semibold text-primary hover:bg-card" href={`/students/${encodeURIComponent(result.student.username)}`}>Open profile</Link>}
          </div>
          <dl className="mt-4 grid grid-cols-3 divide-x rounded-2xl border bg-background">
            {[
              ["Score", result.score],
              ["Marks", result.scoreBreakdown?.marksScore],
              ["Attendance", result.scoreBreakdown?.attendanceScore],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 px-1.5 py-2.5 sm:p-4">
                <dt className="text-xs break-words text-muted-foreground sm:text-sm">{label}</dt>
                <dd className="mt-1 text-lg font-bold text-primary sm:text-2xl">{percent(typeof value === "number" ? value : null)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {canList && (
        <details className={`${panel} no-print`} open={requestedId ? undefined : true}>
          <summary className="cursor-pointer py-2 text-sm font-semibold">Choose a student</summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm font-medium">Find a student
              <input type="search" className={field} value={search} onChange={(event) => { setSearch(event.target.value); setSelectedId(""); }} placeholder="Name or username" />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Student
              <select aria-label="Student" className={field} value={active} onChange={(event) => {
                const id = event.target.value;
                setSelectedId(id);
                const url = new URL(window.location.href);
                if (id) url.searchParams.set("studentId", id);
                else url.searchParams.delete("studentId");
                window.history.replaceState(null, "", url);
              }} disabled={list.isPending && !active}>
                {!active && <option value="">{list.isPending ? "Loading students…" : "No students"}</option>}
                {active && !students.some(({ id }) => id === active) && <option value={active}>{directStudent?.name || "Linked student"}</option>}
                {students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Class
              <select aria-label="Class" className={field} value={classId} onChange={(event) => { setClassId(event.target.value); setSelectedId(""); }}>
                <option value="">All classes</option>
                {classes.data?.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Group
              <select aria-label="Group" className={field} value={group} onChange={(event) => { setGroup(event.target.value); setSelectedId(""); }}>
                <option value="">All groups</option><option value="excellent">Doing well</option><option value="medium">On track</option><option value="weak">Needs help</option>
              </select>
            </label>
          </div>
          {list.isError && <p role="alert" className="mt-2 text-sm text-destructive">Couldn’t load students. <button type="button" className="min-h-11 text-primary underline" onClick={() => void list.refetch()}>Try again</button></p>}
        </details>
      )}

      {active && report.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading report…</p>
        : report.isError ? <div role="alert" className={panel}>
          <p className="text-sm">{report.error.message}</p>
          {report.error.message === "Couldn’t load this report." && <button type="button" onClick={() => void report.refetch()} className="min-h-11 text-sm font-semibold text-primary">Try again</button>}
        </div>
        : result ? (
          <>
            {result.explanation?.overallSummary && <p className={`${panel} text-sm leading-relaxed text-muted-foreground`}>{result.explanation.overallSummary}</p>}
            {notes.length > 0 && <div className="grid gap-3 md:grid-cols-3">
              {notes.map(({ title, rows }) => <section key={title} className={panel}>
                <h3 className="font-semibold">{title}</h3>
                <ul className="mt-2 list-disc space-y-2 pl-4 text-sm leading-relaxed break-words text-muted-foreground">{rows?.map((text, i) => <li key={i}>{text}</li>)}</ul>
              </section>)}
            </div>}
            <div className="grid gap-3 xl:grid-cols-2">
              <section className={panel}>
                <h3 className="mb-3 font-semibold">Subject results</h3>
                {result.subjectComparison?.length ? <SubjectBarChart data={result.subjectComparison} /> : <p className="text-sm text-muted-foreground">No subject results yet.</p>}
              </section>
              <section className={panel}>
                <h3 className="mb-3 font-semibold">Score over time</h3>
                {result.trendData?.length ? <AreaTrendChart data={result.trendData} /> : <p className="text-sm text-muted-foreground">No score history yet.</p>}
              </section>
            </div>
          </>
        ) : !list.isPending && <p className="text-sm text-muted-foreground">Choose a student to see their report.</p>}
    </div>
  );
}
