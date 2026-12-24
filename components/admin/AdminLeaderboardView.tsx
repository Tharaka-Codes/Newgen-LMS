"use client";

import * as React from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { DataLoader } from "@/components/ui/data-loader";
import { AdminSurface } from "./AdminUI";

interface FormattedLeaderboardEntry {
  id: string;
  rank: number;
  gradeRank: number;
  movement: "up" | "down" | "same" | "new";
  movementDelta: number;
  studentId: string;
  studentName: string;
  grade: string;
  score: number;
  marksScore: number;
  attendanceScore: number;
}

interface LeaderboardResponse {
  snapshot: {
    _id: string;
    syncedAt: string;
    source: "cron" | "manual";
  } | null;
  top10: FormattedLeaderboardEntry[];
  canSync: boolean;
}

const GRADE_PILLS = [
  { label: "All", value: "all" },
  { label: "G6", value: "Grade 6" },
  { label: "G7", value: "Grade 7" },
  { label: "G8", value: "Grade 8" },
  { label: "G9", value: "Grade 9" },
  { label: "G10", value: "Grade 10" },
  { label: "G11", value: "Grade 11" },
];

export function AdminLeaderboardView() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [selectedGrade, setSelectedGrade] = React.useState("all");
  const [confirmSyncOpen, setConfirmSyncOpen] = React.useState(false);

  const { data, isLoading, isError, refetch } = useQuery<{ data: LeaderboardResponse }>({
    queryKey: ["staff-leaderboard", selectedGrade],
    queryFn: async () => {
      const q = selectedGrade !== "all" ? `?grade=${encodeURIComponent(selectedGrade)}` : "";
      const res = await fetch(`/api/v1/leaderboard${q}`);
      if (!res.ok) throw new Error("Failed to load leaderboard");
      return res.json();
    },
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/leaderboard/sync", { method: "POST" });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error?.message || "Failed to sync");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Leaderboard synced");
      queryClient.invalidateQueries({ queryKey: ["staff-leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["student-leaderboard"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (isError) return (
    <div className="space-y-3">
      <h1 className="text-3xl font-bold tracking-tight">Leaderboard</h1>
      <p role="alert" className="text-sm text-muted-foreground">Couldn’t load rankings. <button type="button" className="min-h-11 font-semibold text-primary" onClick={() => void refetch()}>Try again</button></p>
    </div>
  );
  if (isLoading || !data?.data) {
    return <DataLoader text="Loading rankings..." minHeight="min-h-[300px]" />;
  }

  const { snapshot, top10, canSync } = data.data;
  const formattedSyncTime = snapshot?.syncedAt
    ? new Date(snapshot.syncedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "Never";

  return (
    <div className="space-y-4">
      <h1 className="text-[1.75rem] font-bold tracking-tight sm:text-4xl">Leaderboard</h1>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid min-w-0 gap-1 text-sm font-medium">Grade
          <select className="min-h-11 rounded-xl border border-input bg-background px-3" value={selectedGrade} onChange={(event) => setSelectedGrade(event.target.value)}>
            {GRADE_PILLS.map((pill) => <option key={pill.value} value={pill.value}>{pill.label}</option>)}
          </select>
        </label>
        {canSync && <Button onClick={() => setConfirmSyncOpen(true)} disabled={syncMutation.isPending} className="min-h-11 rounded-xl gap-2">
          <RefreshCw className={cn("size-4", syncMutation.isPending && "animate-spin")} /> Update rankings
        </Button>}
      </div>
      <p className="text-sm text-muted-foreground">Last updated · {formattedSyncTime}</p>
      <AdminSurface className="p-3 sm:p-5">
        {top10.length ? (
          <ol className="divide-y">
            {top10.map((entry) => {
              const rank = selectedGrade === "all" ? entry.rank : entry.gradeRank;
              return (
                <li key={entry.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 py-3 sm:items-center sm:gap-x-4">
                  <span className="grid min-h-9 min-w-9 place-items-center rounded-lg bg-secondary px-1 text-sm font-bold text-primary">{rank}</span>
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{entry.studentName}</p>
                    <p className="text-xs leading-relaxed break-words text-muted-foreground">{[entry.grade, `Marks ${entry.marksScore}%`, `Attendance ${entry.attendanceScore}%`].join(" · ")}</p>
                    {hasPermission("analysis.viewStudents") && entry.studentId && <Link href={`/analysis?studentId=${encodeURIComponent(entry.studentId)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">Open report</Link>}
                  </div>
                  <p className="text-right text-sm font-bold text-primary">{entry.score}<span className="block text-xs font-medium text-muted-foreground">Score</span></p>
                </li>
              );
            })}
          </ol>
        ) : <p className="p-3 text-sm text-muted-foreground">No rankings yet.</p>}
      </AdminSurface>

      <AlertDialog open={confirmSyncOpen} onOpenChange={setConfirmSyncOpen}>
        <AlertDialogContent className="rounded-3xl max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Update rankings?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Use the latest marks and attendance.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full h-9 text-xs">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => syncMutation.mutate()} className="rounded-full h-9 text-xs">
              Update
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
