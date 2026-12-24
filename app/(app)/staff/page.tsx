"use client";

import { useAuth } from "@/hooks/useAuth";
import { TeacherStaffView } from "@/components/teacher/TeacherStaffView";
import { AdminStaffView } from "@/components/admin/AdminStaffView";

export default function StaffPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "admin" || user.role === "super_admin") {
    return <AdminStaffView />;
  }

  return <TeacherStaffView />;
}
