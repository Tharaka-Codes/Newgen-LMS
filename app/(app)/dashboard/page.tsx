"use client";

import { useAuth } from "@/hooks/useAuth";
import { StudentHomeView } from "@/components/student/StudentHomeView";
import { TeacherDashboardView } from "@/components/teacher/TeacherDashboardView";
import { StaffDashboardView } from "@/components/staff/StaffDashboardView";
import { AdminDashboardView } from "@/components/admin/AdminDashboardView";

export default function DashboardPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "student") {
    return <StudentHomeView />;
  }

  if (user.role === "teacher") {
    return <TeacherDashboardView />;
  }

  if (user.role === "staff") {
    return <StaffDashboardView />;
  }

  return <AdminDashboardView />;
}
