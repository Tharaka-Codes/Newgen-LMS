"use client";

import { useAuth } from "@/hooks/useAuth";
import { TeacherSubjectsView } from "@/components/teacher/TeacherSubjectsView";
import { AdminSubjectsView } from "@/components/admin/AdminSubjectsView";

export default function SubjectsPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "admin" || user.role === "super_admin") {
    return <AdminSubjectsView />;
  }

  return <TeacherSubjectsView />;
}
