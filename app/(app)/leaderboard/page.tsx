"use client";

import { redirect } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { AdminLeaderboardView } from "@/components/admin/AdminLeaderboardView";

export default function LeaderboardPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;

  if (user.role === "student") {
    redirect("/dashboard");
  }

  return <AdminLeaderboardView />;
}
