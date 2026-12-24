"use client";

import { useAuth } from "@/hooks/useAuth";
import { TeacherClassesView } from "@/components/teacher/TeacherClassesView";
import { AdminClassesView } from "@/components/admin/AdminClassesView";

export default function ClassesPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "admin" || user.role === "super_admin") {
    return <AdminClassesView />;
  }

  return <TeacherClassesView />;
}
