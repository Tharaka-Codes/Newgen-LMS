"use client";

import { useAuth } from "@/hooks/useAuth";
import { TeacherExamsView } from "@/components/teacher/TeacherExamsView";
import { AdminExamsView } from "@/components/admin/AdminExamsView";

export default function ExamsPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "admin" || user.role === "super_admin") {
    return <AdminExamsView />;
  }

  return <TeacherExamsView />;
}
