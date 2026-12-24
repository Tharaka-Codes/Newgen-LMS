"use client";

import { useAuth } from "@/hooks/useAuth";
import { StudentMarksView } from "@/components/student/StudentMarksView";
import { TeacherMarksView } from "@/components/teacher/TeacherMarksView";
import { AdminMarksView } from "@/components/admin/AdminMarksView";

export default function MarksPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "student") {
    return <StudentMarksView />;
  }

  if (user.role === "admin" || user.role === "super_admin") {
    return <AdminMarksView />;
  }

  return <TeacherMarksView />;
}
