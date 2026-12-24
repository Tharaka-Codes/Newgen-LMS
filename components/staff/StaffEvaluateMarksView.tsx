"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lock,
  Save,
  Search,
  Send,
  Unlock,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataLoader } from "@/components/ui/data-loader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { calculateGrade } from "@/modules/marks/schema";
import { ScheduledEvaluationItem } from "@/modules/marks/service";
import { EvaluationWindowInfo } from "@/modules/marks/evaluation-window";
import { formatScheduledCategoryLabel } from "@/modules/attendance/schedule";
import {
  STAFF_CATEGORY_STYLE,
  StaffScheduleHero,
  formatReadableDate,
  useClientDateState,
} from "./staffSchedulePrimitives";

type EvaluationFilterCategory = "all" | "exam" | "test" | "paper" | "assignment";

interface ScheduledMarksResponse {
  date: string;
  summary: {
    totalScheduled: number;
    examsCount: number;
    testsCount: number;
    papersCount: number;
    assignmentsCount: number;
    completedCount: number;
    pendingCount: number;
  };
  evaluations: ScheduledEvaluationItem[];
}

interface GridEntry {
  studentId: string;
  studentName: string;
  username: string;
  classId: string;
  score: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  attendanceStatus: "present" | "absent" | "excused";
  remarks?: string;
  status?: string;
}

interface EntryOverride {
  score?: number;
  attendanceStatus?: "present" | "absent" | "excused";
  remarks?: string;
}

interface AssessmentSummary {
  id: string;
  title: string;
  type?: string;
  subject?: string;
  classes?: string[];
  totalMarks: number;
  passMark: number;
  status?: string;
  evaluationWindow?: EvaluationWindowInfo;
}

function matchesEvaluationFilter(
  item: ScheduledEvaluationItem,
  filter: EvaluationFilterCategory
): boolean {
  if (filter === "all") return true;
  if (filter === "exam") return item.category === "exam";
  if (filter === "paper") return item.category === "paper";
  if (filter === "assignment") return item.category === "assignment";
  return item.category === "test" || item.category === "mcq_quiz";
}

function ScheduledEvaluationCard({
  item,
  onSelect,
}: {
  item: ScheduledEvaluationItem;
  onSelect: () => void;
}) {
  const isScheduleLocked = !item.evaluationWindow?.hasEnded;
  const statusLabel = isScheduleLocked
    ? item.evaluationWindow.availability === "ongoing"
      ? `Ends ${item.evaluationWindow.opensAtTime || item.endTime}`
      : `Starts ${item.startTime}`
    : item.evaluationStatus === "completed"
    ? "Submitted"
    : item.evaluationStatus === "draft"
    ? "Draft saved"
    : "Waiting for marks";

  return (
    <div className="bg-background border border-border rounded-2xl p-5 flex flex-col justify-between gap-4 card-themed">
      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-foreground break-words">
          {item.title}
        </h2>
        <p className="text-sm text-muted-foreground break-words">
          {[
            formatScheduledCategoryLabel(item.category),
            item.subject,
            `${item.startTime}–${item.endTime}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="text-xs text-muted-foreground break-words">
          {[
            statusLabel,
            `${item.evaluatedCount}/${item.expectedCount} graded`,
            `${item.totalMarks} marks (pass ${item.passMark})`,
            item.classNames.length > 0 ? item.classNames.join(", ") : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {isScheduleLocked && (
          <p className="text-xs font-medium text-primary pt-1">
            {item.evaluationWindow.availability === "ongoing"
              ? `In progress — marks open after ${item.evaluationWindow.opensAtTime || item.endTime}.`
              : `Marks open after ${item.evaluationWindow.opensAtTime || item.endTime}.`}
          </p>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3 text-sm">
        <button
          type="button"
          onClick={onSelect}
          className={cn(
            "inline-flex min-h-9 items-center rounded-lg text-sm font-semibold hover:underline cursor-pointer",
            isScheduleLocked || item.evaluationStatus === "completed"
              ? "text-foreground hover:text-primary"
              : "text-primary"
          )}
        >
          {isScheduleLocked
            ? "View"
            : item.evaluationStatus === "completed"
            ? "Results"
            : "Enter marks"}
        </button>
      </div>
    </div>
  );
}

function StaffMarksEvaluationSheet({
  assessmentId,
  previewCard,
  canEvaluate,
  canEditSubmitted,
  onBack,
}: {
  assessmentId: string;
  previewCard: ScheduledEvaluationItem | null;
  canEvaluate: boolean;
  canEditSubmitted: boolean;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const [searchStudent, setSearchStudent] = React.useState("");
  const [overrides, setOverrides] = React.useState<Record<string, EntryOverride>>({});
  const [isUnlockEditing, setIsUnlockEditing] = React.useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = React.useState(false);
  const inputRefs = React.useRef<Map<number, HTMLInputElement>>(new Map());

  const { data: gridResponse, isLoading, error } = useQuery({
    queryKey: ["evaluation-grid", assessmentId],
    queryFn: async () => {
      const res = await fetch(`/api/v1/marks/evaluate?assessmentId=${assessmentId}`);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message || "Failed to load evaluation grid");
      }
      return res.json();
    },
  });

  const assessment: AssessmentSummary | undefined = gridResponse?.data?.assessment;
  const serverEntries: GridEntry[] = React.useMemo(
    () => gridResponse?.data?.entries || [],
    [gridResponse]
  );

  const entries: GridEntry[] = React.useMemo(
    () =>
      serverEntries.map((entry) => {
        const ov = overrides[entry.studentId];
        if (!ov) return entry;
        const attendanceStatus = ov.attendanceStatus ?? entry.attendanceStatus;
        const score =
          attendanceStatus === "absent" ? 0 : ov.score ?? entry.score;
        const percentage =
          attendanceStatus === "absent"
            ? 0
            : entry.totalMarks > 0
            ? Math.round((score / entry.totalMarks) * 100)
            : 0;
        const grade =
          attendanceStatus === "absent" ? "W" : calculateGrade(percentage);
        return {
          ...entry,
          attendanceStatus,
          score,
          percentage,
          grade,
          remarks: ov.remarks ?? entry.remarks,
        };
      }),
    [serverEntries, overrides]
  );

  const evaluationWindow = assessment?.evaluationWindow ?? previewCard?.evaluationWindow;
  const isLockedBySchedule = evaluationWindow ? !evaluationWindow.hasEnded : false;

  const isAlreadyEvaluated =
    assessment?.status === "completed" ||
    (serverEntries.length > 0 && serverEntries.every((e) => e.status === "submitted"));
  const isLocked = isLockedBySchedule || (isAlreadyEvaluated && !isUnlockEditing);

  const saveMutation = useMutation({
    mutationFn: async (status: "draft" | "submitted") => {
      const res = await fetch("/api/v1/marks/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assessmentId,
          status,
          entries: entries.map((e) => ({
            studentId: e.studentId,
            classId: e.classId,
            score: e.score,
            attendanceStatus: e.attendanceStatus,
            remarks: e.remarks,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to save marks");
      return json.data;
    },
    onSuccess: (_, status) => {
      setOverrides({});
      setConfirmSubmitOpen(false);
      setIsUnlockEditing(false);
      queryClient.invalidateQueries({ queryKey: ["evaluation-grid", assessmentId] });
      queryClient.invalidateQueries({ queryKey: ["staff-scheduled-marks"] });
      queryClient.invalidateQueries({ queryKey: ["marks"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(
        status === "submitted"
          ? "Marks submitted and finalized successfully."
          : "Marks draft saved successfully."
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleScoreChange = (studentId: string, val: string) => {
    if (!canEvaluate || isLocked) return;
    const score = Math.max(0, Number(val) || 0);
    setOverrides((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId], score },
    }));
  };

  const handleToggleAbsent = (entry: GridEntry) => {
    if (!canEvaluate || isLocked) return;
    const nextAttendance = entry.attendanceStatus === "absent" ? "present" : "absent";
    setOverrides((prev) => ({
      ...prev,
      [entry.studentId]: {
        ...prev[entry.studentId],
        attendanceStatus: nextAttendance,
        score: nextAttendance === "absent" ? 0 : prev[entry.studentId]?.score ?? entry.score,
      },
    }));
  };

  const handleRemarksChange = (studentId: string, remarks: string) => {
    if (!canEvaluate || isLocked) return;
    setOverrides((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId], remarks },
    }));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, currentIndex: number) => {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      const next = inputRefs.current.get(currentIndex + 1);
      if (next) {
        next.focus();
        next.select();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = inputRefs.current.get(currentIndex - 1);
      if (prev) {
        prev.focus();
        prev.select();
      }
    }
  };

  const handleAttemptSubmit = () => {
    if (!canEvaluate || isLocked || !assessment) return;

    const outOfBounds = entries.filter(
      (e) =>
        e.attendanceStatus === "present" &&
        (Number(e.score) < 0 || Number(e.score) > assessment.totalMarks)
    );
    if (outOfBounds.length > 0) {
      toast.error(
        `Scores must be between 0 and ${assessment.totalMarks}. Check ${outOfBounds.length} invalid row(s).`
      );
      return;
    }

    setConfirmSubmitOpen(true);
  };

  const title = assessment?.title || previewCard?.title || "Marks Evaluation";
  const maxMarks = assessment?.totalMarks ?? previewCard?.totalMarks ?? 100;
  const passMark = assessment?.passMark ?? previewCard?.passMark ?? 40;
  const presentCount = entries.filter((e) => e.attendanceStatus !== "absent").length;
  const absentCount = entries.filter((e) => e.attendanceStatus === "absent").length;
  const passingCount = entries.filter(
    (e) => e.attendanceStatus !== "absent" && e.score >= passMark
  ).length;
  const avgPct =
    presentCount > 0
      ? Math.round(
          entries
            .filter((e) => e.attendanceStatus !== "absent")
            .reduce((sum, e) => sum + e.percentage, 0) / presentCount
        )
      : 0;

  const filteredEntries = entries.filter(
    (e) =>
      !searchStudent ||
      e.studentName.toLowerCase().includes(searchStudent.toLowerCase()) ||
      e.username.toLowerCase().includes(searchStudent.toLowerCase())
  );

  const categoryKey = (assessment?.type || previewCard?.category || "exam") as NonNullable<
    ScheduledEvaluationItem["category"]
  >;
  const catStyle = STAFF_CATEGORY_STYLE[categoryKey] || STAFF_CATEGORY_STYLE.exam;

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 bg-card border border-border rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-secondary hover:bg-secondary/80 text-xs font-bold text-foreground border border-border/60 transition-colors cursor-pointer"
              >
                <ArrowLeft className="size-3.5" />
                <span>Back to Assigned Evaluations</span>
              </button>

              <span
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border",
                  catStyle.badge
                )}
              >
                <span>{formatScheduledCategoryLabel(categoryKey)}</span>
              </span>
            </div>

            <div>
              <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
                {title}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground font-medium mt-1">
                {assessment?.subject || previewCard?.subject || "Assessment"} • Total Marks: {maxMarks} • Pass Mark: {passMark}
                {previewCard ? ` • ${formatReadableDate(previewCard.date)}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border/50">
            <span className="text-xs text-muted-foreground font-medium">
              Press <kbd className="px-1.5 py-0.5 rounded bg-secondary font-bold text-foreground">Enter</kbd> or{" "}
              <kbd className="px-1.5 py-0.5 rounded bg-secondary font-bold text-foreground">↓</kbd> to jump down
            </span>

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => saveMutation.mutate("draft")}
                disabled={!canEvaluate || isLocked || saveMutation.isPending || entries.length === 0}
                className="rounded-full h-10 px-5 text-xs font-bold gap-1.5"
              >
                <Save className="size-3.5" />
                <span>{canEvaluate ? "Save Draft" : "View Only"}</span>
              </Button>
              <Button
                type="button"
                onClick={handleAttemptSubmit}
                disabled={!canEvaluate || isLocked || saveMutation.isPending || entries.length === 0}
                className="rounded-full h-10 px-5 text-xs font-bold gap-1.5"
              >
                {isLockedBySchedule ? <Lock className="size-3.5" /> : <Send className="size-3.5" />}
                <span>
                  {isLockedBySchedule
                    ? "Locked Until End"
                    : isAlreadyEvaluated && !isUnlockEditing
                    ? "Submitted"
                    : "Submit Marks"}
                </span>
              </Button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-primary text-primary-foreground rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between pb-3">
              <span className="px-2.5 py-0.5 rounded-full bg-primary-foreground/15 text-[11px] font-semibold tracking-wide">
                {isLockedBySchedule
                  ? "LOCKED"
                  : isAlreadyEvaluated
                  ? "SUBMITTED"
                  : "GRADING"}
              </span>
              <span className="text-xs font-medium text-primary-foreground/80 tabular-nums">
                {entries.length} Students
              </span>
            </div>
            <p className="text-3xl font-bold tabular-nums mt-1">{avgPct}% Avg</p>
            <p className="text-xs text-primary-foreground/80 mt-0.5">
              {passingCount} passing out of {presentCount} present
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-4 mt-4 border-t border-primary-foreground/20 text-center">
            <div className="bg-primary-foreground/10 rounded-xl py-2 px-1">
              <p className="text-sm font-bold tabular-nums">{entries.length}</p>
              <p className="text-[10px] text-primary-foreground/80 font-medium">Total</p>
            </div>
            <div className="bg-primary-foreground/10 rounded-xl py-2 px-1">
              <p className="text-sm font-bold tabular-nums">{presentCount}</p>
              <p className="text-[10px] text-primary-foreground/80 font-medium">Present</p>
            </div>
            <div className="bg-primary-foreground/10 rounded-xl py-2 px-1">
              <p className="text-sm font-bold tabular-nums">{absentCount}</p>
              <p className="text-[10px] text-primary-foreground/80 font-medium">Absent</p>
            </div>
          </div>
        </div>
      </section>

      {isLockedBySchedule && evaluationWindow && (
        <div className="p-4 rounded-2xl bg-secondary border border-border text-foreground flex items-start gap-3">
          <Clock aria-hidden="true" className="size-5 text-primary shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-sm">
              {evaluationWindow.availability === "ongoing"
                ? "Assessment in progress — marks locked"
                : "Marks open after this assessment ends"}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {evaluationWindow.message}
            </p>
          </div>
        </div>
      )}

      {!isLockedBySchedule && isAlreadyEvaluated && (
        <div className="p-4 rounded-2xl bg-warm-surface border border-border text-warm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="size-5 shrink-0 text-warm" />
            <div>
              <p className="font-bold text-sm">Marks already submitted</p>
              <p className="text-xs text-foreground/80 mt-0.5">
                Marks have been finalized.{" "}
                {canEditSubmitted
                  ? "Use Unlock to edit if you need to update marks."
                  : "Contact an instructor or admin to modify finalized marks."}
              </p>
            </div>
          </div>
          {canEditSubmitted ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsUnlockEditing((prev) => !prev)}
              className="rounded-full text-xs font-semibold shrink-0 gap-1.5"
            >
              {isUnlockEditing ? (
                <>
                  <Lock className="size-3.5" />
                  <span>Lock Sheet</span>
                </>
              ) : (
                <>
                  <Unlock className="size-3.5" />
                  <span>Unlock to Edit</span>
                </>
              )}
            </Button>
          ) : (
            <span className="text-xs font-semibold text-warm px-3 py-1 bg-background border border-border rounded-full shrink-0">
              Read Only
            </span>
          )}
        </div>
      )}

      <section className="bg-card border border-border rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
          <div>
            <h3 className="font-extrabold text-base text-foreground">Marks Entry Grid</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Grades calculate automatically against {maxMarks} total marks.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search student..."
              value={searchStudent}
              onChange={(e) => setSearchStudent(e.target.value)}
              className="w-full h-10 pl-10 pr-4 rounded-full bg-secondary/50 border border-border/70 text-xs font-medium placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        {isLoading ? (
          <DataLoader text="Loading marks evaluation grid..." minHeight="min-h-[240px]" />
        ) : error ? (
          <div className="py-12 text-center space-y-2 text-muted-foreground">
            <p className="text-sm font-bold text-foreground">Unable to Load Marks Sheet</p>
            <p className="text-xs">{(error as Error).message}</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground space-y-2">
            <Users className="size-10 mx-auto opacity-40 text-primary" />
            <p className="text-sm font-bold text-foreground">No Students Enrolled</p>
            <p className="text-xs max-w-sm mx-auto">
              There are no active enrolled students in this assessment&apos;s classes yet.
            </p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            No students match &ldquo;{searchStudent}&rdquo;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/60 text-muted-foreground text-left text-xs uppercase tracking-wider">
                  <th className="pb-3 font-bold pl-2">#</th>
                  <th className="pb-3 font-bold">Student</th>
                  <th className="pb-3 font-bold text-center w-28">Attendance</th>
                  <th className="pb-3 font-bold w-32">Score (/ {maxMarks})</th>
                  <th className="pb-3 font-bold text-center w-24">%</th>
                  <th className="pb-3 font-bold text-center w-20">Grade</th>
                  <th className="pb-3 font-bold">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredEntries.map((entry, idx) => {
                  const isAbsent = entry.attendanceStatus === "absent";
                  const isInvalid = !isAbsent && (entry.score < 0 || entry.score > entry.totalMarks);
                  return (
                    <tr key={entry.studentId} className="hover:bg-secondary/30 transition-colors">
                      <td className="py-3.5 pl-2 text-xs font-bold text-muted-foreground tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3.5">
                        <span className="font-bold text-foreground block">{entry.studentName}</span>
                        <span className="text-[11px] text-muted-foreground">@{entry.username}</span>
                      </td>
                      <td className="py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleAbsent(entry)}
                          disabled={!canEvaluate || isLocked}
                          className={cn(
                            "px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors",
                            isAbsent
                              ? "bg-destructive/10 text-destructive border border-destructive/30"
                              : "bg-success-surface text-success border border-border",
                            (!canEvaluate || isLocked) && "opacity-70 cursor-not-allowed"
                          )}
                        >
                          {isAbsent ? "Absent" : "Present"}
                        </button>
                      </td>
                      <td className="py-3.5">
                        <Input
                          ref={(el) => {
                            if (el) inputRefs.current.set(idx, el);
                            else inputRefs.current.delete(idx);
                          }}
                          type="number"
                          min={0}
                          max={entry.totalMarks}
                          disabled={isAbsent || !canEvaluate || isLocked}
                          value={isAbsent ? 0 : entry.score}
                          onChange={(e) => handleScoreChange(entry.studentId, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, idx)}
                          className={cn(
                            "w-26 text-center rounded-full h-9 tabular-nums font-bold",
                            isInvalid && "border-destructive bg-destructive/5 text-destructive focus:ring-destructive"
                          )}
                        />
                      </td>
                      <td className="py-3.5 text-center tabular-nums font-bold text-foreground">
                        {entry.percentage}%
                      </td>
                      <td className="py-3.5 text-center">
                        <span className="inline-flex items-center justify-center size-8 rounded-full bg-secondary text-primary font-bold text-xs">
                          {entry.grade}
                        </span>
                      </td>
                      <td className="py-3.5 pr-2">
                        <Input
                          placeholder="Optional remark"
                          disabled={!canEvaluate || isLocked}
                          value={entry.remarks || ""}
                          onChange={(e) => handleRemarksChange(entry.studentId, e.target.value)}
                          className="rounded-full h-9 text-xs"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmSubmitOpen}
        onOpenChange={setConfirmSubmitOpen}
        title="Confirm Final Marks Submission"
        description="Once submitted, marks are finalized and student scorecards/analytics will update immediately."
        confirmLabel="Confirm & Submit"
        isDestructive={false}
        onConfirm={() => saveMutation.mutate("submitted")}
      />
    </div>
  );
}

/**
 * Staff Evaluate Marks view:
 * 1) Default screen shows cards for the selected date's exams, tests/quizzes, papers,
 *    and assignments assigned to the logged-in staff member.
 * 2) Clicking any card opens that assessment's marks evaluation sheet.
 */
export function StaffEvaluateMarksView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryAssessmentId = searchParams?.get("assessmentId") || "";

  const { user, hasPermission } = useAuth();
  const { selectedDate, setSelectedDate, todayDate } = useClientDateState();
  const [categoryFilter, setCategoryFilter] =
    React.useState<EvaluationFilterCategory>("all");
  const [selectedItem, setSelectedItem] = React.useState<ScheduledEvaluationItem | null>(null);
  const [dismissedQueryId, setDismissedQueryId] = React.useState<string | null>(null);

  const canEvaluate = hasPermission("marks.evaluate");
  const canEditSubmitted = hasPermission("marks.update");
  const hasAccess = canEvaluate || hasPermission("marks.view");

  const { data: scheduledResponse, isLoading } = useQuery({
    queryKey: ["staff-scheduled-marks", user?.id, user?.centerId, selectedDate],
    queryFn: async () => {
      const res = await fetch(`/api/v1/marks/scheduled?date=${selectedDate}`);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message || "Failed to load assigned evaluations");
      }
      return res.json() as Promise<{ data: ScheduledMarksResponse }>;
    },
    enabled: Boolean(hasAccess && selectedDate),
  });

  const activeAssessmentId =
    selectedItem?.id ||
    (queryAssessmentId && queryAssessmentId !== dismissedQueryId ? queryAssessmentId : null);

  const handleDateChange = (nextDate: string) => {
    setSelectedDate(nextDate);
    setSelectedItem(null);
  };

  const handleBackToCards = () => {
    setSelectedItem(null);
    if (queryAssessmentId) {
      setDismissedQueryId(queryAssessmentId);
      router.replace("/evaluate-marks");
    }
  };

  if (!hasAccess) {
    return (
      <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-2">
        <ClipboardList className="size-10 mx-auto text-muted-foreground" />
        <h3 className="text-lg font-bold text-foreground">Marks evaluation restricted</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          You don’t have permission to evaluate marks. Ask an admin to grant access.
        </p>
      </div>
    );
  }

  if (activeAssessmentId) {
    return (
      <StaffMarksEvaluationSheet
        key={activeAssessmentId}
        assessmentId={activeAssessmentId}
        previewCard={selectedItem}
        canEvaluate={canEvaluate}
        canEditSubmitted={canEditSubmitted}
        onBack={handleBackToCards}
      />
    );
  }

  const schedule = scheduledResponse?.data;
  const evaluations = schedule?.evaluations || [];
  const summary = schedule?.summary || {
    totalScheduled: 0,
    examsCount: 0,
    testsCount: 0,
    papersCount: 0,
    assignmentsCount: 0,
    completedCount: 0,
    pendingCount: 0,
  };

  const visibleEvaluations = evaluations.filter((item) =>
    matchesEvaluationFilter(item, categoryFilter)
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <StaffScheduleHero
        title="Assigned Marks Evaluations"
        selectedDate={selectedDate}
        todayDate={todayDate}
        onDateChange={handleDateChange}
        filterTabs={[
          { key: "all", label: "All Evaluations", count: summary.totalScheduled },
          { key: "exam", label: "Exams", count: summary.examsCount },
          { key: "test", label: "Tests & Quizzes", count: summary.testsCount },
          { key: "paper", label: "Papers", count: summary.papersCount },
          { key: "assignment", label: "Assignments", count: summary.assignmentsCount },
        ]}
        activeFilter={categoryFilter}
        onFilterChange={setCategoryFilter}
        summaryBadgeLabel="MARKS QUEUE"
        totalScheduled={summary.totalScheduled}
        summarySubtitle={`${summary.completedCount} submitted • ${summary.pendingCount} remaining`}
        statTiles={[
          { label: "Submitted", value: summary.completedCount },
          { label: "Pending", value: summary.pendingCount },
        ]}
      />

      <section>
        {!selectedDate || isLoading ? (
          <DataLoader text="Loading assigned assessments for this date..." minHeight="min-h-[260px]" />
        ) : evaluations.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-10 text-center space-y-3">
            <ClipboardList className="size-10 mx-auto text-muted-foreground" />
            <h3 className="text-base font-bold text-foreground">
              No assigned evaluations on {formatReadableDate(selectedDate)}
            </h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Use the date controls above to check another date.
            </p>
            {todayDate && selectedDate !== todayDate && (
              <div className="pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleDateChange(todayDate)}
                  className="rounded-full h-9 px-4 text-xs font-semibold"
                >
                  Back to Today
                </Button>
              </div>
            )}
          </div>
        ) : visibleEvaluations.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-1.5">
            <p className="text-sm font-bold text-foreground">No matching assessments</p>
            <p className="text-xs text-muted-foreground">
              No assessments match this category on {formatReadableDate(selectedDate)}.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleEvaluations.map((item) => (
              <ScheduledEvaluationCard
                key={`${item.id}:${item.date}`}
                item={item}
                onSelect={() => setSelectedItem(item)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
