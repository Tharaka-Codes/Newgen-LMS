"use client";

import * as React from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Award,
  BookOpen,
  Settings2,
  TrendingUp,
  Users,
} from "lucide-react";
import { SmartBackButton } from "@/components/shared/BackNavigation";
import { cn } from "@/lib/utils";
import {
  StudentDetailRecord,
} from "@/components/students/studentProfileTypes";
import {
  StudentClassesTab,
  StudentMarksTab,
  StudentOverviewTab,
} from "@/components/students/StudentOverviewTab";
import { StudentAnalysisTab } from "@/components/students/StudentAnalysisTab";
import { StudentActionsTab } from "@/components/students/StudentActionsTab";

const TABS = [
  { id: "overview", label: "Overview", icon: Users },
  { id: "classes", label: "Classes", icon: BookOpen },
  { id: "marks", label: "Marks", icon: Award },
  { id: "analysis", label: "Insights", icon: TrendingUp },
  { id: "actions", label: "Account", icon: Settings2 },
] as const;

type TabType = (typeof TABS)[number]["id"];

export default function StudentDetailsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-5 animate-pulse">
          <div className="h-44 bg-card border border-border rounded-[28px]" />
          <div className="h-72 bg-background border border-border rounded-[28px]" />
        </div>
      }
    >
      <StudentDetailsContent />
    </React.Suspense>
  );
}

function StudentDetailsContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, hasPermission } = useAuth();

  const usernameParam = (params?.username as string) || "";
  const rawTab = searchParams?.get("tab") || "overview";
  const currentTab: TabType =
    rawTab === "account"
      ? "actions"
      : TABS.some((t) => t.id === rawTab)
        ? (rawTab as TabType)
        : "overview";

  const setTab = (tab: TabType) => {
    const sp = new URLSearchParams(searchParams?.toString() || "");
    sp.set("tab", tab);
    router.replace(`/students/${usernameParam}?${sp.toString()}`);
  };

  const { data: studentData, isLoading, error } = useQuery<{ data: StudentDetailRecord }>({
    queryKey: ["student-details", usernameParam, user?.centerId],
    queryFn: async () => {
      const res = await fetch(`/api/v1/students/${usernameParam}`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error?.message || "Failed to load student");
      }
      return res.json();
    },
    enabled: !!usernameParam && !!user,
  });

  const student = studentData?.data;

  React.useEffect(() => {
    if (student?.username && usernameParam !== student.username) {
      const sp = searchParams?.toString();
      router.replace(`/students/${student.username}${sp ? `?${sp}` : ""}`);
    }
  }, [student?.username, usernameParam, router, searchParams]);

  if (isLoading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-44 bg-card border border-border rounded-[28px]" />
        <div className="h-72 bg-background border border-border rounded-[28px]" />
      </div>
    );
  }

  if (error || !student) {
    return (
      <div className="bg-background border border-border rounded-[28px] p-12 text-center space-y-4">
        <AlertCircle className="size-12 text-destructive mx-auto" />
        <h2 className="text-xl font-black text-foreground">Student not found</h2>
        <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
          {error instanceof Error
            ? error.message
            : "The student profile was not found or access is restricted."}
        </p>
        <SmartBackButton
          fallbackHref="/students"
          fallbackLabel="Back to students"
          variant="button"
          className="border-border"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <SmartBackButton fallbackHref="/students" fallbackLabel="Back to students" />
        {hasPermission("analysis.viewStudents") && (
          <Link href={`/analysis?studentId=${encodeURIComponent(student.id)}`} className="inline-flex min-h-11 items-center rounded-xl border bg-background px-3 text-sm font-semibold text-primary hover:bg-card">Open report</Link>
        )}
      </div>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border bg-secondary p-5 sm:p-6">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold break-words sm:text-3xl">{student.name}</h1>
          <p className="mt-1 text-sm break-words text-muted-foreground">{[student.grade, student.admissionNo, `@${student.username}`].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="rounded-lg border bg-background px-2.5 py-1 text-xs font-semibold capitalize text-muted-foreground">{student.status}</span>
      </section>

      <nav aria-label="Student profile sections" className="flex flex-wrap gap-1 rounded-xl border bg-card p-1.5 no-print">
        {TABS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={currentTab === id} onClick={() => setTab(id)} className={cn("min-h-11 rounded-lg px-3 text-sm font-semibold hover:bg-secondary", currentTab === id && "bg-secondary text-primary")}>{label}</button>
        ))}
      </nav>

      {currentTab === "analysis" && <p className="rounded-xl bg-warm-surface p-3 text-sm text-warm">AI insights can contain mistakes. Check the student’s records.</p>}

      {/* Active Tab Body */}
      {currentTab === "overview" && (
        <StudentOverviewTab student={student} onNavigateTab={setTab} />
      )}

      {currentTab === "classes" && <StudentClassesTab student={student} />}

      {currentTab === "marks" && <StudentMarksTab student={student} />}

      {currentTab === "analysis" && <StudentAnalysisTab studentId={student.id} />}

      {currentTab === "actions" && (
        <StudentActionsTab
          key={`${student.id}:${student.name}:${student.phone || ""}:${student.email || ""}:${student.grade}:${student.status}:${student.guardian?.phone || ""}`}
          student={student}
          onOpenAnalysis={() => setTab("analysis")}
        />
      )}
    </div>
  );
}
