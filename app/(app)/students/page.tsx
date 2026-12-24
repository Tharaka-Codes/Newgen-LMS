"use client";

import { useAuth } from "@/hooks/useAuth";
import { TeacherStudentsView } from "@/components/teacher/TeacherStudentsView";
import { AdminStudentsView } from "@/components/admin/AdminStudentsView";

export default function StudentsPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "admin" || user.role === "super_admin") {
    return <AdminStudentsView />;
  }

  return <TeacherStudentsView />;
}
