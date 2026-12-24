"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { ScoreHistoryLineChart } from "@/components/charts/ScoreHistoryLineChart";
import {
  StudentDetailRecord,
  formatAssessmentTypeLabel,
  formatClassScheduleSummary,
} from "./studentProfileTypes";

export function StudentOverviewTab({
  student,
  onNavigateTab,
}: {
  student: StudentDetailRecord;
  onNavigateTab: (tab: "analysis" | "marks" | "classes" | "actions") => void;
}) {
  const subjects = [...(student.subjectBreakdown || [])].sort((a, b) => b.average - a.average);
  const bestSubject = subjects[0];
  const lowestSubject = subjects.length > 1 ? subjects[subjects.length - 1] : undefined;
  const att = student.attendanceBreakdown;
  const attendedCount = (att?.presentCount || 0) + (att?.lateCount || 0) + (att?.excusedCount || 0);
  const totalSessions = att?.totalFinalized || 0;
  const recentMarks = student.marks.slice(0, 4);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Row 1: 4 Concise High-Signal KPI Tiles for Teachers */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">Marks average</p>
          <p className="text-2xl font-bold text-foreground tabular-nums">
            {student.marksScore !== null && student.marksScore !== undefined
              ? `${student.marksScore}%`
              : "—"}
          </p>
          <p className="text-xs text-muted-foreground">
            {student.marks.length} {student.marks.length === 1 ? "test" : "tests"}
          </p>
        </div>

        <div className="bg-secondary border border-border rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">Attendance</p>
          <p className="text-2xl font-bold text-foreground tabular-nums">
            {student.attendanceScore !== null && student.attendanceScore !== undefined
              ? `${student.attendanceScore}%`
              : "—"}
          </p>
          <p className="text-xs text-muted-foreground">
            {totalSessions > 0
              ? `${attendedCount} of ${totalSessions} sessions`
              : "No sessions finalized"}
          </p>
        </div>

        <div className="bg-background border border-border rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">Best subject</p>
          <p className="text-lg font-bold text-foreground break-words">
            {bestSubject ? bestSubject.subject : "Not enough data"}
          </p>
          <p className="text-xs font-semibold text-success tabular-nums">
            {bestSubject ? `${bestSubject.average}% avg` : "Waiting for marks"}
          </p>
        </div>

        <div className="bg-background border border-border rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">Needs focus</p>
          <p className="text-lg font-bold text-foreground break-words">
            {lowestSubject ? lowestSubject.subject : bestSubject ? "All balanced" : "—"}
          </p>
          <p
            className={cn(
              "text-xs font-semibold tabular-nums",
              lowestSubject && lowestSubject.average < 60 ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {lowestSubject ? `${lowestSubject.average}% avg` : "No gap"}
          </p>
        </div>
      </section>

      {/* Row 2: Score Trajectory + Teacher Contact & Guardian Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-background border border-border rounded-[26px] p-6 flex flex-col justify-between">
          <ScoreHistoryLineChart studentId={student.id} height={230} />
        </div>

        <div className="lg:col-span-5 bg-background border border-border rounded-[26px] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-sm font-extrabold text-foreground">Teacher Quick Info</h3>
              <button
                type="button"
                onClick={() => onNavigateTab("actions")}
                className="text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                Edit Details
              </button>
            </div>

            {/* Guardian Outreach Callout */}
            <div className="p-4 rounded-2xl bg-card border border-border space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Guardian Contact
              </span>
              <p className="text-sm font-extrabold text-foreground">
                {student.guardian?.name || "Not provided"}
                {student.guardian?.relation ? (
                  <span className="text-xs font-semibold text-muted-foreground">
                    {" "}
                    ({student.guardian.relation})
                  </span>
                ) : null}
              </p>
              {student.guardian?.phone ? (
                <a
                  href={`tel:${student.guardian.phone}`}
                  className="inline-flex items-center text-xs font-bold text-primary hover:underline"
                >
                  {student.guardian.phone}
                </a>
              ) : (
                <p className="text-xs text-muted-foreground">No guardian phone recorded</p>
              )}
            </div>

            {/* Key Student Info Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-card border border-border">
                <span className="text-[11px] text-muted-foreground font-semibold block">Admission No</span>
                <span className="font-bold text-foreground mt-0.5 block">{student.admissionNo}</span>
              </div>
              <div className="p-3 rounded-2xl bg-card border border-border">
                <span className="text-[11px] text-muted-foreground font-semibold block">Joined</span>
                <span className="font-bold text-foreground mt-0.5 block">
                  {new Date(student.joinedAt).toLocaleDateString()}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-card border border-border truncate">
                <span className="text-[11px] text-muted-foreground font-semibold block">Student Phone</span>
                <span className="font-bold text-foreground mt-0.5 block truncate">
                  {student.phone || "—"}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-card border border-border truncate">
                <span className="text-[11px] text-muted-foreground font-semibold block">Email</span>
                <span className="font-bold text-foreground mt-0.5 block truncate">
                  {student.email || "—"}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab("analysis")}
            className="w-full min-h-11 py-2.5 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            Open insights
          </button>
        </div>
      </section>

      {/* Row 3: Subject Snapshot + Recent Results */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-background border border-border rounded-[26px] p-6 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <h3 className="text-sm font-extrabold text-foreground">Subject Performance</h3>
            <span className="text-xs font-semibold text-muted-foreground">
              {subjects.length} subject(s)
            </span>
          </div>

          {subjects.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              Subject averages appear once assessments are graded.
            </p>
          ) : (
            <div className="space-y-3.5">
              {subjects.map((sub) => (
                <div key={sub.subject} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-foreground">{sub.subject}</span>
                    <span className="text-primary tabular-nums">{sub.average}%</span>
                  </div>
                  <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${Math.min(100, sub.average)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-background border border-border rounded-[26px] p-6 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <h3 className="text-sm font-extrabold text-foreground">Recent Results</h3>
            <button
              type="button"
              onClick={() => onNavigateTab("marks")}
              className="text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              View All ({student.marks.length})
            </button>
          </div>

          {recentMarks.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">No assessment marks yet.</p>
          ) : (
            <div className="divide-y divide-border/70">
              {recentMarks.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-foreground truncate">
                      {m.assessmentTitle}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {m.subject || formatAssessmentTypeLabel(m.type)} •{" "}
                      {new Date(m.evaluatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-bold text-foreground tabular-nums">
                      {m.score}/{m.totalMarks}
                    </span>
                    <span className="size-7 rounded-full bg-secondary text-primary border border-border inline-flex items-center justify-center text-[11px] font-black">
                      {m.grade}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export function StudentClassesTab({ student }: { student: StudentDetailRecord }) {
  const enrollments = student.enrollments || [];

  if (enrollments.length === 0) {
    return (
      <div className="bg-background border border-border rounded-2xl p-10 text-center space-y-2">
        <h3 className="text-sm font-bold text-foreground">No classes yet</h3>
        <p className="text-xs text-muted-foreground">
          Use the Account tab to enroll this student in a class.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-in fade-in duration-200">
      {enrollments.map((item) => (
        <div
          key={item.id}
          className="bg-background border border-border rounded-2xl p-5 flex flex-col justify-between gap-4 card-themed"
        >
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-foreground break-words">
              {item.className}
            </h3>
            <p className="text-sm text-muted-foreground break-words">
              {[
                item.subject && item.subject !== "-" ? item.subject : item.grade,
                formatClassScheduleSummary(item.schedule),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-xs text-muted-foreground break-words">
              {[
                item.teacher && item.teacher !== "-" ? item.teacher : null,
                `Joined ${new Date(item.enrolledAt).toLocaleDateString()}`,
                item.status !== "active" ? item.status : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3 text-sm">
            <Link
              href={`/classes/${item.slug || item.classId}`}
              className="inline-flex min-h-9 items-center rounded-lg text-sm font-semibold text-foreground hover:text-primary hover:underline"
            >
              View class
            </Link>
          </div>
        </div>
      ))}
    </div>
  );
}

export function StudentMarksTab({ student }: { student: StudentDetailRecord }) {
  const [typeFilter, setTypeFilter] = React.useState<string>("all");
  const marks = student.marks || [];

  const filteredMarks = marks.filter((m) => {
    if (typeFilter === "all") return true;
    if (typeFilter === "test") return m.type === "test" || m.type === "mcq_quiz";
    return m.type === typeFilter;
  });

  const avgPct =
    marks.length > 0
      ? Math.round(marks.reduce((sum, m) => sum + (m.percentage || 0), 0) / marks.length)
      : 0;
  const highestPct =
    marks.length > 0 ? Math.max(...marks.map((m) => m.percentage || 0)) : 0;
  const passCount = marks.filter((m) => (m.percentage || 0) >= 35).length;
  const passRate = marks.length > 0 ? Math.round((passCount / marks.length) * 100) : 0;

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-card border border-border rounded-xl p-4">
          <span className="text-[11px] font-bold text-muted-foreground block">Assessments</span>
          <span className="text-xl font-black text-foreground tabular-nums">{marks.length}</span>
        </div>
        <div className="bg-secondary border border-border rounded-xl p-4">
          <span className="text-[11px] font-bold text-muted-foreground block">Average Score</span>
          <span className="text-xl font-black text-primary tabular-nums">
            {marks.length > 0 ? `${avgPct}%` : "—"}
          </span>
        </div>
        <div className="bg-background border border-border rounded-xl p-4">
          <span className="text-[11px] font-bold text-muted-foreground block">Highest Score</span>
          <span className="text-xl font-black text-foreground tabular-nums">
            {marks.length > 0 ? `${highestPct}%` : "—"}
          </span>
        </div>
        <div className="bg-background border border-border rounded-xl p-4">
          <span className="text-[11px] font-bold text-muted-foreground block">Pass Rate</span>
          <span className="text-xl font-black text-success tabular-nums">
            {marks.length > 0 ? `${passRate}%` : "—"}
          </span>
        </div>
      </div>

      {/* Filter Pills + Marks Card List */}
      <div className="bg-background border border-border rounded-[26px] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
          <h3 className="text-sm font-extrabold text-foreground">Marks</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all", label: "All" },
              { id: "exam", label: "Exams" },
              { id: "test", label: "Tests & Quizzes" },
              { id: "paper", label: "Papers" },
              { id: "assignment", label: "Assignments" },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setTypeFilter(pill.id)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer",
                  typeFilter === pill.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground border border-border"
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {filteredMarks.length === 0 ? (
          <p className="text-xs text-muted-foreground py-10 text-center">
            No recorded marks found for this filter.
          </p>
        ) : (
          <div className="divide-y divide-border/80">
            {filteredMarks.map((m) => (
              <div
                key={m.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary text-primary border border-border">
                      {formatAssessmentTypeLabel(m.type)}
                    </span>
                    <Link
                      href={`/exams/${m.assessmentSlug || m.assessmentId}`}
                      className="text-sm font-bold text-foreground hover:text-primary hover:underline transition-colors break-words"
                    >
                      {m.assessmentTitle}
                    </Link>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {m.subject && m.subject !== "-" ? `${m.subject} • ` : ""}
                    {new Date(m.evaluatedAt).toLocaleDateString()}
                    {m.attendanceStatus === "absent" ? " • Absent" : ""}
                    {m.feedback ? ` • “${m.feedback}”` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-4 self-end sm:self-center shrink-0">
                  <div className="w-24 hidden md:block">
                    <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${Math.min(100, m.percentage)}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right min-w-[64px]">
                    <span className="text-sm font-extrabold text-foreground block tabular-nums">
                      {m.score} / {m.totalMarks}
                    </span>
                    <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                      {m.percentage}%
                    </span>
                  </div>
                  <span className="size-9 rounded-full bg-secondary text-primary border border-border inline-flex items-center justify-center font-black text-xs">
                    {m.grade}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
