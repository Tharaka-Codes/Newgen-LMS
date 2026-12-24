"use client";

import { useAuth } from "@/hooks/useAuth";
import { StudentAnnouncementsView } from "@/components/student/StudentAnnouncementsView";
import { TeacherAnnouncementsView } from "@/components/teacher/TeacherAnnouncementsView";
import { AdminAnnouncementsView } from "@/components/admin/AdminAnnouncementsView";

export default function AnnouncementsPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "student") {
    return <StudentAnnouncementsView />;
  }

  if (user.role === "admin" || user.role === "super_admin") {
    return <AdminAnnouncementsView />;
  }

  return <TeacherAnnouncementsView />;
}
