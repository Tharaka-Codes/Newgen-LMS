"use client";

import { useAuth } from "@/hooks/useAuth";
import { StaffAttendanceView } from "@/components/staff/StaffAttendanceView";
import { TeacherAttendanceView } from "@/components/teacher/TeacherAttendanceView";
import { AdminAttendanceView } from "@/components/admin/AdminAttendanceView";

export default function AttendancePage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "staff") {
    return <StaffAttendanceView />;
  }

  if (user.role === "admin" || user.role === "super_admin") {
    return <AdminAttendanceView />;
  }

  return <TeacherAttendanceView />;
}
