"use client";

import { Suspense } from "react";
import { useAuth } from "@/hooks/useAuth";
import { StudentAnalysisView } from "@/components/student/StudentAnalysisView";
import { StudentReportView } from "@/components/shared/StudentReportView";

export default function AnalysisPage() {
  const { user, hasPermission } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  if (user.role === "student") return <StudentAnalysisView />;
  if (!hasPermission("analysis.viewStudents")) return <p className="text-sm text-muted-foreground">You don’t have access to student reports.</p>;

  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading report…</p>}>
      <StudentReportView />
    </Suspense>
  );
}
