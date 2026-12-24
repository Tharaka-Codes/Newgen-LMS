"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  Check,
  Copy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { DataLoader } from "@/components/ui/data-loader";
import { Button } from "@/components/ui/button";

interface StaffDashboardData {
  stats: {
    pendingMarksCount: number;
    sessionsTodayCount: number;
    completedMarksCount: number;
    workload?: {
      exams: number;
      tests: number;
      quizzes: number;
      assignments: number;
    };
  };
  pendingAssessments: Array<{
    id: string;
    title: string;
    type: string;
    subject: string;
    date: string;
  }>;
  todaySessions: Array<{
    id: string;
    title: string;
    date: string;
    status: string;
  }>;
}

export function StaffDashboardView() {
  const { user } = useAuth();
  const [filterMode, setFilterMode] = React.useState<"all" | "evaluations" | "attendance">("all");
  const [copied, setCopied] = React.useState(false);

  const { data: dashResponse, isLoading: loadingDash, isError: dashError, refetch: refetchDash } = useQuery({
    queryKey: ["dashboard", "staff", user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/dashboard");
      if (!res.ok) throw new Error("Could not load dashboard.");
      return res.json();
    },
  });

  const { data: attendanceResponse } = useQuery({
    queryKey: ["attendance-overview", user?.centerId],
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const res = await fetch(`/api/v1/attendance/overview?date=${today}`);
      if (!res.ok) return { data: null };
      return res.json();
    },
  });

  const { data: classesResponse } = useQuery({
    queryKey: ["classes", user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      if (!res.ok) return { data: [] };
      return res.json();
    },
  });

  const dashData: StaffDashboardData | undefined = dashResponse?.data;
  const stats = dashData?.stats;
  const overview = attendanceResponse?.data;
  const classesList = classesResponse?.data || [];

  const pendingMarks = stats?.pendingMarksCount ?? 0;
  const completedMarks = stats?.completedMarksCount ?? 0;
  const totalEvaluations = pendingMarks + completedMarks;
  const completionRate = totalEvaluations > 0 ? Math.round((completedMarks / totalEvaluations) * 100) : 0;

  const expectedToday = overview?.expectedToday ?? 0;
  const attendedToday = overview?.attended ?? 0;
  const attendanceRate = expectedToday > 0 ? Math.round((attendedToday / expectedToday) * 100) : 0;

  const workload = stats?.workload || {
    exams: 0,
    tests: 0,
    quizzes: 0,
    assignments: 0,
  };
  const totalWorkload = workload.exams + workload.tests + workload.quizzes + workload.assignments;

  const handleCopyId = () => {
    if (!user?.username) return;
    navigator.clipboard.writeText(`@${user.username}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("Username copied");
  };

  if (loadingDash) {
    return <DataLoader text="Loading dashboard…" minHeight="min-h-[320px]" />;
  }

  if (dashError) {
    return (
      <div className="rounded-2xl border bg-card p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-foreground">Couldn’t load your dashboard.</p>
        <Button variant="outline" size="sm" onClick={() => refetchDash()}>
          Try again
        </Button>
      </div>
    );
  }

  const pendingAssessments = dashData?.pendingAssessments || [];
  const todaySessions = dashData?.todaySessions || [];

  const filteredTasks = [
    ...pendingAssessments.map((a) => ({
      id: a.id,
      title: a.title,
      type: "assessment" as const,
      date: a.date || "Scheduled",
      subject: a.subject,
      done: false,
      href: `/evaluate-marks?assessmentId=${a.id}`,
      actionLabel: "Enter marks",
    })),
    ...todaySessions.map((s) => ({
      id: s.id,
      title: s.title,
      type: "session" as const,
      date: s.date || "Today",
      subject: "Class session",
      done: s.status === "finalized",
      href: "/attendance",
      actionLabel: s.status === "finalized" ? "View" : "Mark",
    })),
  ].filter((item) => {
    if (filterMode === "evaluations") return item.type === "assessment";
    if (filterMode === "attendance") return item.type === "session";
    return true;
  });

  const firstName = user?.name?.split(" ")[0] || "Staff";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-4xl">
            Hello, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {user?.centerName || "Assigned tasks and attendance"}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyId}
          aria-label="Copy your username"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border bg-card px-3 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
        >
          <span>@{user?.username || "staff"}</span>
          {copied ? (
            <Check aria-hidden="true" className="size-3.5 text-success" />
          ) : (
            <Copy aria-hidden="true" className="size-3.5" />
          )}
        </button>
      </div>

      {/* Top summary row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 bg-card border border-border rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
            <div className="flex items-center gap-1 bg-background p-1 rounded-full border border-border">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "evaluations", label: "Marks" },
                  { id: "attendance", label: "Attendance" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer",
                    filterMode === tab.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-xs font-medium text-muted-foreground">
              {classesList.length} {classesList.length === 1 ? "class" : "classes"}
            </span>
          </div>

          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Pending tasks
            </p>
            <p className="mt-1 text-4xl font-bold text-foreground tabular-nums">
              {pendingMarks + (overview?.leftToMark ? 1 : 0)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
            <Link
              href="/evaluate-marks"
              className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Enter marks
            </Link>
            <Link
              href="/attendance"
              className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-5 py-2 text-sm font-semibold text-foreground hover:bg-secondary"
            >
              Mark attendance
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 bg-primary text-primary-foreground rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary-foreground/80">
              Completed evaluations
            </p>
            <div className="mt-2 flex items-baseline gap-3 flex-wrap">
              <span className="text-4xl font-bold tabular-nums">{completedMarks}</span>
              {totalEvaluations > 0 && (
                <span className="rounded-full bg-primary-foreground/15 px-2.5 py-0.5 text-xs font-semibold">
                  {completionRate}% done
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-primary-foreground/20">
            <div className="bg-primary-foreground/10 rounded-xl p-3">
              <p className="text-[11px] font-medium text-primary-foreground/80">Classes</p>
              <p className="text-lg font-bold tabular-nums mt-0.5">{classesList.length}</p>
            </div>
            <div className="bg-primary-foreground/10 rounded-xl p-3">
              <p className="text-[11px] font-medium text-primary-foreground/80">Today</p>
              <p className="text-lg font-bold tabular-nums mt-0.5">{stats?.sessionsTodayCount ?? 0}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom 3 columns */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
        {/* Attendance */}
        <div className="bg-card border border-border rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Attendance today</h2>
          </div>

          <div className="flex flex-col items-center py-2">
            <div className="relative size-32 flex items-center justify-center">
              <svg className="size-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="transparent"
                  className="stroke-border"
                  strokeWidth="10"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="transparent"
                  className="stroke-primary transition-all duration-500"
                  strokeWidth="10"
                  strokeDasharray={`${(attendanceRate * 251.2) / 100} 251.2`}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute text-2xl font-bold tabular-nums text-foreground">
                {expectedToday > 0 ? `${attendanceRate}%` : "—"}
              </span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {expectedToday > 0
                ? `${attendedToday} of ${expectedToday} present`
                : "No sessions scheduled today"}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-3 border-t border-border text-xs">
            <div className="rounded-xl bg-background border border-border p-2">
              <p className="text-muted-foreground">Present</p>
              <p className="font-bold text-success tabular-nums">{attendedToday}</p>
            </div>
            <div className="rounded-xl bg-background border border-border p-2">
              <p className="text-muted-foreground">Absent</p>
              <p className="font-bold text-destructive tabular-nums">{overview?.absent ?? 0}</p>
            </div>
            <div className="rounded-xl bg-background border border-border p-2">
              <p className="text-muted-foreground">To mark</p>
              <p className="font-bold text-warm tabular-nums">{overview?.leftToMark ?? 0}</p>
            </div>
            <div className="rounded-xl bg-background border border-border p-2">
              <p className="text-muted-foreground">Expected</p>
              <p className="font-bold text-foreground tabular-nums">{expectedToday}</p>
            </div>
          </div>
        </div>

        {/* Workload */}
        <div className="bg-card border border-border rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Workload</h2>
          </div>

          <div className="space-y-3">
            <p className="text-3xl font-bold tabular-nums text-foreground">
              {totalWorkload}{" "}
              <span className="text-sm font-medium text-muted-foreground">assigned</span>
            </p>

            {(
              [
                { label: "Exams", value: workload.exams, bar: "bg-chart-1" },
                { label: "Tests", value: workload.tests, bar: "bg-chart-2" },
                { label: "Quizzes", value: workload.quizzes, bar: "bg-chart-4" },
                { label: "Assignments", value: workload.assignments, bar: "bg-chart-3" },
              ] as const
            ).map((row) => (
              <div key={row.label}>
                <div className="flex items-center justify-between text-xs font-medium mb-1">
                  <span className="text-foreground">{row.label}</span>
                  <span className="text-muted-foreground tabular-nums">{row.value}</span>
                </div>
                <div className="h-2 w-full bg-background rounded-full overflow-hidden border border-border">
                  <div
                    className={cn("h-full rounded-full", row.bar)}
                    style={{
                      width: `${totalWorkload > 0 ? Math.min(100, (row.value / totalWorkload) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-border">
            <Link
              href="/evaluate-marks"
              className="inline-flex min-h-9 items-center text-sm font-semibold text-primary hover:underline"
            >
              Open marks
            </Link>
          </div>
        </div>

        {/* Active tasks */}
        <div className="bg-card border border-border rounded-2xl p-5 flex flex-col justify-between gap-4 md:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Active tasks</h2>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {filteredTasks.length}
            </span>
          </div>

          <div className="divide-y divide-border flex-1">
            {filteredTasks.length === 0 ? (
              <div className="py-8 text-center space-y-1.5">
                <p className="text-sm font-semibold text-foreground">All caught up</p>
                <p className="text-xs text-muted-foreground">No pending tasks right now.</p>
              </div>
            ) : (
              filteredTasks.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground break-words">
                      {task.title}
                    </p>
                    <p className="text-xs text-muted-foreground break-words">
                      {task.subject} · {task.date}
                    </p>
                  </div>
                  <Link
                    href={task.href}
                    className={cn(
                      "shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                      task.done
                        ? "border border-border bg-background text-foreground hover:bg-secondary"
                        : "bg-primary text-primary-foreground hover:bg-primary/90"
                    )}
                  >
                    {task.actionLabel}
                  </Link>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Up to 5 tasks</span>
            <Link
              href="/evaluate-marks"
              className="inline-flex min-h-9 items-center font-semibold text-primary hover:underline"
            >
              View all
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
