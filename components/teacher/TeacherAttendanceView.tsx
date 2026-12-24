"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { TeacherHeading, TeacherSearch } from "./TeacherUI";
import { useTeacherClock } from "./useTeacherClock";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  CheckCircle2,
  Users,
  Lock,
  Unlock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { toast } from "sonner";
import { DataLoader } from "@/components/ui/data-loader";

interface ClassItem {
  id: string;
  name: string;
  subject?: string;
}

interface AssessmentItem {
  id: string;
  title: string;
  type?: string;
  subject?: { name: string; code: string } | string;
}

interface SessionStudent {
  studentId: string;
  name: string;
  username: string;
  classId?: string;
  className?: string;
  status: "present" | "absent" | "late" | "excused" | "unmarked";
}

export function TeacherAttendanceView() {
  const params = useSearchParams();
  const classId = params.get("classId") || "";
  const assessmentId = params.get("assessmentId") || "";
  const date = params.get("date") || "";
  return <TeacherAttendanceContent key={`${classId}:${assessmentId}:${date}`} classId={classId} assessmentId={assessmentId} date={date} />;
}

function TeacherAttendanceContent({ classId, assessmentId, date }: { classId: string; assessmentId: string; date: string }) {
  const queryClient = useQueryClient();
  const { user, hasPermission, hasAnyPermission } = useAuth();
  const canMark = hasAnyPermission(["attendance.mark", "attendance.create"]);
  const canEditAttendance = hasPermission("attendance.update");
  const hasAccess = hasPermission("attendance.view") || canMark;

  const [sessionKind, setSessionKind] = React.useState<"class" | "assessment">(assessmentId ? "assessment" : "class");
  const { today: defaultDate } = useTeacherClock();
  const [dateChoice, setSelectedDate] = React.useState(/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "");
  const selectedDate = dateChoice || defaultDate;
  const [selectedClassId, setSelectedClassId] = React.useState(classId);
  const [selectedAssessmentId, setSelectedAssessmentId] = React.useState(assessmentId);
  const [searchStudent, setSearchStudent] = React.useState("");
  const [finishConfirmOpen, setFinishConfirmOpen] = React.useState(false);
  const [unlockScopeKey, setUnlockScopeKey] = React.useState<string | null>(null);

  // Fetch classes
  const { data: classesData, isLoading: loadingClasses } = useQuery({
    queryKey: ["classes", user?.role, user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      if (!res.ok) throw new Error("Failed to load classes");
      return res.json();
    },
  });

  // Fetch assessments (tests, exams, quizzes, assignments)
  const { data: assessmentsData, isLoading: loadingAssessments } = useQuery({
    queryKey: ["assessments", user?.role, user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/exams");
      if (!res.ok) throw new Error("Failed to load assessments");
      return res.json();
    },
  });

  const classes: ClassItem[] = classesData?.data || [];
  const assessments: AssessmentItem[] = assessmentsData?.data || [];

  const activeClassId = selectedClassId || (classes.length > 0 ? classes[0].id : "");
  const activeAssessmentId =
    selectedAssessmentId || (assessments.length > 0 ? assessments[0].id : "");

  const activeRefId = sessionKind === "class" ? activeClassId : activeAssessmentId;
  const scopeKey = `${sessionKind}:${activeRefId}:${selectedDate}`;

  // Fetch session attendance
  const { data: sessionData, isLoading: loadingSession } = useQuery({
    queryKey: ["session-attendance", sessionKind, activeRefId, selectedDate],
    queryFn: async () => {
      if (!activeRefId) return null;
      const paramName = sessionKind === "assessment" ? "assessmentId" : "classId";
      const res = await fetch(
        `/api/v1/attendance/session?kind=${sessionKind}&${paramName}=${activeRefId}&date=${selectedDate}`
      );
      if (!res.ok) throw new Error("Failed to load session attendance");
      return res.json();
    },
    enabled: !!activeRefId,
  });

  const [draftState, setDraftState] = React.useState<{
    key: string;
    rows: SessionStudent[];
  } | null>(null);

  const serverStudents: SessionStudent[] = sessionData?.data?.students || [];
  const students: SessionStudent[] =
    draftState?.key === scopeKey ? draftState.rows : serverStudents;

  const setStudents = (updater: (prev: SessionStudent[]) => SessionStudent[]) => {
    setDraftState((prev) => {
      const base = prev?.key === scopeKey ? prev.rows : serverStudents;
      return { key: scopeKey, rows: updater(base) };
    });
  };

  const isAlreadyFinalized = sessionData?.data?.session?.isFinalized === true;
  const isUnlockEditing = unlockScopeKey === scopeKey;
  const setIsUnlockEditing = (value: React.SetStateAction<boolean>) => {
    setUnlockScopeKey((prev) => {
      const current = prev === scopeKey;
      const next = typeof value === "function" ? value(current) : value;
      return next ? scopeKey : null;
    });
  };
  const isLocked = isAlreadyFinalized && !isUnlockEditing;

  // Save session mutation
  const saveSessionMutation = useMutation({
    mutationFn: async (finalize: boolean) => {
      const recordsToSave = students
        .filter((s) => s.status !== "unmarked" || finalize)
        .map((s) => ({
          studentId: s.studentId,
          classId: s.classId || (sessionKind === "class" ? activeRefId : undefined),
          status: s.status === "unmarked" ? ("absent" as const) : s.status,
        }));

      const res = await fetch("/api/v1/attendance/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: sessionKind,
          refId: activeRefId,
          date: selectedDate,
          startTime: "08:00",
          endTime: "18:00",
          records: recordsToSave,
          finalize,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to save attendance");
      return json.data;
    },
    onSuccess: (_, finalize) => {
      queryClient.invalidateQueries({ queryKey: ["session-attendance"] });
      queryClient.invalidateQueries({ queryKey: ["attendance-overview"] });
      setFinishConfirmOpen(false);
      setIsUnlockEditing(false);
      toast.success(
        finalize
          ? "Attendance finalized! Unmarked students recorded as Absent."
          : "Attendance draft saved successfully."
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleStatusChange = (studentId: string, newStatus: SessionStudent["status"]) => {
    if (isLocked) {
      toast.error("This session is finalized. Unlock editing to modify records.");
      return;
    }
    setStudents((prev) =>
      prev.map((s) => (s.studentId === studentId ? { ...s, status: newStatus } : s))
    );
  };

  const handleMarkAllPresent = () => {
    if (isLocked) {
      toast.error("This session is finalized. Unlock editing to modify records.");
      return;
    }
    setStudents((prev) => prev.map((st) => ({ ...st, status: "present" })));
    toast.info("All marked present. Save to confirm.");
  };

  const presentCount = students.filter((s) => s.status === "present").length;
  const lateCount = students.filter((s) => s.status === "late").length;
  const absentCount = students.filter((s) => s.status === "absent").length;

  if (!hasAccess) {
    return (
      <div className="min-h-[350px] flex flex-col items-center justify-center p-8 text-center space-y-3 bg-card border border-border rounded-3xl shadow-sm">
        <Users className="size-12 text-muted-foreground/40" />
        <h3 className="text-lg font-bold text-foreground">Attendance unavailable</h3>
        <p className="text-sm text-muted-foreground max-w-md">
          Ask your admin for access.
        </p>
      </div>
    );
  }

  const currentItemCount = sessionKind === "class" ? classes.length : assessments.length;

  return (
    <div className="space-y-5">
      <TeacherHeading title="Attendance" />

      {/* 1. Session Controls: Kind Switcher + Class/Test Selector + Date + Save/Finish */}
      <section className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-4">
          <div className="grid min-w-0 flex-1 gap-3 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,11rem)]">
            <div role="group" aria-label="Session kind" className="inline-flex items-center bg-background border border-border rounded-xl p-1 shrink-0">
              <button
                type="button"
                aria-pressed={sessionKind === "class"}
                onClick={() => setSessionKind("class")}
                className={cn(
                  "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                  sessionKind === "class"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Classes
              </button>
              <button
                type="button"
                aria-pressed={sessionKind === "assessment"}
                onClick={() => setSessionKind("assessment")}
                className={cn(
                  "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                  sessionKind === "assessment"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Tests
              </button>
            </div>

            {/* Target Select Dropdown */}
            <div className="min-w-0">
              {sessionKind === "class" ? (
                <Select
                  aria-label="Class"
                  value={activeClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  disabled={loadingClasses || classes.length === 0}
                >
                  {loadingClasses ? (
                    <option value="">Loading classes…</option>
                  ) : classes.length === 0 ? (
                    <option value="">No classes assigned to you</option>
                  ) : (
                    classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.subject ? `(${c.subject})` : ""}
                      </option>
                    ))
                  )}
                </Select>
              ) : (
                <Select
                  aria-label="Test"
                  value={activeAssessmentId}
                  onChange={(e) => setSelectedAssessmentId(e.target.value)}
                  disabled={loadingAssessments || assessments.length === 0}
                >
                  {loadingAssessments ? (
                    <option value="">Loading assessments...</option>
                  ) : assessments.length === 0 ? (
                    <option value="">No tests or assessments assigned</option>
                  ) : (
                    assessments.map((a) => {
                      const subLabel =
                        typeof a.subject === "object" && a.subject !== null
                          ? a.subject.code || a.subject.name
                          : a.subject;
                      return (
                        <option key={a.id} value={a.id}>
                          [{a.type ? a.type.toUpperCase() : "TEST"}] {a.title} {subLabel ? `(${subLabel})` : ""}
                        </option>
                      );
                    })
                  )}
                </Select>
              )}
            </div>

            {/* Date Picker */}
            <div className="min-w-0">
              <input
                type="date"
                aria-label="Attendance date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full h-12 px-4 rounded-full bg-secondary border border-border text-xs sm:text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5 xl:self-center">
            <Button
              variant="outline"
              onClick={() => saveSessionMutation.mutate(false)}
              disabled={isLocked || saveSessionMutation.isPending || students.length === 0 || !canMark}
              className="rounded-full h-11 px-5 text-xs font-bold"
            >
              {canMark ? "Save draft" : "View Only"}
            </Button>
            <Button
              onClick={() => setFinishConfirmOpen(true)}
              disabled={isLocked || saveSessionMutation.isPending || students.length === 0 || !canMark}
              className="rounded-full h-11 px-6 text-xs font-bold gap-1.5"
            >
              {isAlreadyFinalized && !isUnlockEditing ? (
                <>
                  <CheckCircle2 className="size-4 text-success" />
                  <span>Finished</span>
                </>
              ) : (
                <span>Finish attendance</span>
              )}
            </Button>
          </div>
        </div>

        {/* Finalized Session Lock Alert Banner */}
        {isAlreadyFinalized && (
          <div className="p-4 rounded-2xl bg-warm-surface border border-warm/30 text-warm dark:text-warm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="size-5 shrink-0 text-warm" />
              <div>
                <p className="font-extrabold text-sm">Attendance is finished</p>
                <p className="text-xs opacity-90 mt-0.5">
                  Attendance has already been marked and finalized for this session. Modifying records is locked to protect student records.
                </p>
              </div>
            </div>
            {canEditAttendance ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsUnlockEditing((prev) => !prev)}
                className="rounded-full text-xs font-bold border-warm/30 hover:bg-warm/20 shrink-0 gap-1.5"
              >
                {isUnlockEditing ? (
                  <>
                    <Lock className="size-3.5" />
                    <span>Lock Session</span>
                  </>
                ) : (
                  <>
                    <Unlock className="size-3.5" />
                    <span>Unlock to Edit</span>
                  </>
                )}
              </Button>
            ) : (
              <span className="text-xs font-bold text-warm dark:text-warm px-3 py-1 bg-warm/20 rounded-full shrink-0">
                Read Only
              </span>
            )}
          </div>
        )}
      </section>

      {/* 2. Student Roster Attendance Grid with Search + Summary + Bulk Action */}
      <section className="bg-background border border-border rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
            <TeacherSearch label="Find a student" value={searchStudent} onChange={setSearchStudent} />
            <p className="text-xs sm:text-sm font-medium text-muted-foreground tabular-nums">
              {presentCount} present · {lateCount} late · {absentCount} absent
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleMarkAllPresent}
            disabled={!canMark || isLocked || !students.length}
            className="rounded-full"
          >
            Mark all present
          </Button>
        </div>

        {loadingClasses || loadingAssessments || loadingSession ? (
          <DataLoader text="Loading attendance sheet..." minHeight="min-h-[200px]" />
        ) : currentItemCount === 0 ? (
          <div className="py-12 text-center text-muted-foreground space-y-2">
            <Users className="size-10 mx-auto opacity-40 text-primary" />
            <p className="text-sm font-bold text-foreground">
              {sessionKind === "class" ? "No Classes Assigned" : "No Assessments Assigned"}
            </p>
            <p className="text-xs max-w-sm mx-auto">
              {sessionKind === "class"
                ? "You do not have any class batches assigned to your account yet. Please ask your instructor or administrator to assign you to a class."
                : "You do not have any tests or assessments assigned to your account yet. Please ask your teacher to assign you as an evaluator."}
            </p>
          </div>
        ) : students.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground space-y-2">
            <Users className="size-10 mx-auto opacity-40 text-primary" />
            <p className="text-sm font-bold text-foreground">No students enrolled</p>
            <p className="text-xs">
              {sessionKind === "class"
                ? 'Go to "My Classes" to enroll students into this class batch first.'
                : "Enrolled students from attached classes will appear here automatically."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {students
              .filter(
                (s) =>
                  !searchStudent ||
                  s.name.toLowerCase().includes(searchStudent.toLowerCase()) ||
                  s.username.toLowerCase().includes(searchStudent.toLowerCase())
              )
              .map((st, idx) => (
                <div
                  key={st.studentId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between py-3.5 hover:bg-secondary/30 px-3 rounded-2xl transition-colors gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-black text-muted-foreground w-6 tabular-nums">
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold break-words">{st.name}</p>
                        {st.className && sessionKind === "assessment" && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary text-muted-foreground border border-border">
                            {st.className}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">{st.username}</p>
                    </div>
                  </div>

                  {/* Status Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:self-center">
                    {(["present", "late", "absent", "excused"] as const).map((stat) => (
                      <button
                        key={stat}
                        type="button"
                        onClick={() => handleStatusChange(st.studentId, stat)}
                        aria-pressed={st.status === stat}
                        disabled={isLocked || !canMark}
                        className={cn(
                          "min-h-11 px-2.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer",
                          st.status === stat
                            ? stat === "present"
                              ? "bg-success text-primary-foreground shadow-sm"
                              : stat === "late"
                              ? "bg-warm text-primary-foreground shadow-sm"
                              : stat === "absent"
                              ? "bg-destructive text-primary-foreground shadow-sm"
                              : "bg-primary text-primary-foreground shadow-sm"
                            : "bg-secondary text-muted-foreground hover:bg-secondary/80 border border-border",
                          isLocked && "opacity-70 cursor-not-allowed"
                        )}
                      >
                        {stat}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>

      {/* Finalize Confirm Dialog */}
      <ConfirmDialog
        open={finishConfirmOpen}
        onOpenChange={setFinishConfirmOpen}
        title="Finalize Attendance?"
        description="Are you sure you want to finalize attendance for this session? Any unmarked students will be automatically recorded as Absent. Once finalized, records cannot be changed without special edit permission."
        confirmLabel="Yes, Finalize"
        isDestructive={false}
        onConfirm={() => saveSessionMutation.mutate(true)}
      />
    </div>
  );
}
