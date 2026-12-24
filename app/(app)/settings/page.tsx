"use client";

import { useAuth } from "@/hooks/useAuth";
import { StudentSettingsView } from "@/components/student/StudentSettingsView";
import { TeacherSettingsView } from "@/components/teacher/TeacherSettingsView";
import { AdminSettingsView } from "@/components/admin/AdminSettingsView";

export default function SettingsPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "student") {
    return <StudentSettingsView />;
  }

  if (user.role === "admin" || user.role === "super_admin") {
    return <AdminSettingsView />;
  }

  return <TeacherSettingsView />;
}
