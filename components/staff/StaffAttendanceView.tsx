"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  CheckCircle2,
  Lock,
  Search,
  Unlock,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DataLoader } from "@/components/ui/data-loader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import {
  ScheduledAttendanceItem,
  formatScheduledCategoryLabel,
} from "@/modules/attendance/schedule";
import {
  STAFF_CATEGORY_STYLE,
  StaffScheduleHero,
  formatReadableDate,
  useClientDateState,
} from "./staffSchedulePrimitives";

type FilterCategory = "all" | "class" | "exam" | "test" | "assignment";
type StudentAttendanceStatus = "present" | "absent" | "late" | "excused" | "unmarked";

interface SessionStudent {
  studentId: string;
  name: string;
  username: string;
  classId?: string;
  className?: string;
  status: StudentAttendanceStatus;
}

interface ScheduledResponse {
  date: string;
  dayOfWeek: number;
  summary: {
    totalScheduled: number;
    classesCount: number;
    examsCount: number;
    testsCount: number;
    assignmentsCount: number;
    assessmentsCount: number;
    finalizedCount: number;
    pendingCount: number;
  };
  sessions: ScheduledAttendanceItem[];
}

const STATUS_BUTTONS: Array<{
  value: "present" | "late" | "absent" | "excused";
  label: string;
  activeClass: string;
}> = [
  { value: "present", label: "Present", activeClass: "bg-success text-primary-foreground" },
  { value: "late", label: "Late", activeClass: "bg-warm text-primary-foreground" },
  { value: "absent", label: "Absent", activeClass: "bg-destructive text-destructive-foreground" },
  { value: "excused", label: "Excused", activeClass: "bg-primary text-primary-foreground" },
];

function matchesCategoryFilter(item: ScheduledAttendanceItem, filter: FilterCategory): boolean {
  if (filter === "all") return true;
  if (filter === "class") return item.category === "class";
  if (filter === "exam") return item.category === "exam";
  if (filter === "assignment") return item.category === "assignment";
  return item.category === "test" || item.category === "mcq_quiz" || item.category === "paper";
}

function ScheduledSessionCard({
  item,
  onSelect,
}: {
  item: ScheduledAttendanceItem;
  onSelect: () => void;
}) {
  const statusLabel =
    item.sessionStatus === "finalized"
      ? "Finalized"
      : item.sessionStatus === "draft"
      ? "In progress"
      : "Pending";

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
            `${item.markedCount}/${item.expectedCount} marked`,
            item.kind === "assessment" && item.classNames.length > 0
              ? item.classNames.join(", ")
              : item.kind === "class" && item.teacherName
              ? item.teacherName
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3 text-sm">
        <button
          type="button"
          onClick={onSelect}
          className={cn(
            "inline-flex min-h-9 items-center rounded-lg text-sm font-semibold hover:underline cursor-pointer",
            item.isFinalized ? "text-foreground hover:text-primary" : "text-primary"
          )}
        >
          {item.isFinalized ? "View" : "Mark attendance"}
        </button>
      </div>
    </div>
  );
}

function StaffSessionMarkingSheet({
  session,
  date,
  canMark,
  canEditAttendance,
  onBack,
}: {
  session: ScheduledAttendanceItem;
  date: string;
  canMark: boolean;
  canEditAttendance: boolean;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const [searchStudent, setSearchStudent] = React.useState("");
  const [statusOverrides, setStatusOverrides] = React.useState<
    Record<string, StudentAttendanceStatus>
  >({});
  const [isUnlockEditing, setIsUnlockEditing] = React.useState(false);
  const [finishConfirmOpen, setFinishConfirmOpen] = React.useState(false);

  const { data: sessionResponse, isLoading } = useQuery({
    queryKey: ["session-attendance", session.kind, session.id, date],
    queryFn: async () => {
      const paramName = session.kind === "assessment" ? "assessmentId" : "classId";
      const res = await fetch(
        `/api/v1/attendance/session?kind=${session.kind}&${paramName}=${session.id}&date=${date}`
      );
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message || "Failed to load session attendance");
      }
      return res.json();
    },
  });

  const serverStudents: SessionStudent[] = React.useMemo(
    () => sessionResponse?.data?.students || [],
    [sessionResponse]
  );

  const students: SessionStudent[] = React.useMemo(
    () =>
      serverStudents.map((st) => ({
        ...st,
        status: statusOverrides[st.studentId] ?? st.status,
      })),
    [serverStudents, statusOverrides]
  );

  const isAlreadyFinalized = sessionResponse?.data?.session?.isFinalized === true;
  const isLocked = isAlreadyFinalized && !isUnlockEditing;

  const saveSessionMutation = useMutation({
    mutationFn: async (finalize: boolean) => {
      const recordsToSave = students
        .filter((s) => s.status !== "unmarked" || finalize)
        .map((s) => ({
          studentId: s.studentId,
          classId: s.classId || (session.kind === "class" ? session.id : ""),
          status: s.status === "unmarked" ? ("absent" as const) : s.status,
        }));

      const res = await fetch("/api/v1/attendance/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: session.kind,
          refId: session.id,
          date,
          startTime: session.startTime || "08:00",
          endTime: session.endTime || "18:00",
          records: recordsToSave,
          finalize,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to save attendance");
      return json.data;
    },
    onSuccess: (_, finalize) => {
      setStatusOverrides({});
      setFinishConfirmOpen(false);
      setIsUnlockEditing(false);
      queryClient.invalidateQueries({ queryKey: ["session-attendance"] });
      queryClient.invalidateQueries({ queryKey: ["staff-scheduled-attendance"] });
      queryClient.invalidateQueries({ queryKey: ["attendance-overview"] });
      toast.success(
        finalize
          ? "Attendance finalized. Any unmarked students were marked Absent."
          : "Attendance draft saved."
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleStatusChange = (
    studentId: string,
    newStatus: "present" | "late" | "absent" | "excused"
  ) => {
    if (!canMark) {
      toast.error("You do not have permission to mark attendance.");
      return;
    }
    if (isLocked) {
      toast.error("This session is finalized. Unlock editing to modify records.");
      return;
    }
    setStatusOverrides((prev) => ({ ...prev, [studentId]: newStatus }));
  };

  const handleMarkAllPresent = () => {
    if (!canMark) {
      toast.error("You do not have permission to mark attendance.");
      return;
    }
    if (isLocked) {
      toast.error("This session is finalized. Unlock editing to modify records.");
      return;
    }
    const next: Record<string, StudentAttendanceStatus> = {};
    for (const st of serverStudents) {
      next[st.studentId] = "present";
    }
    setStatusOverrides(next);
    toast.info("All students marked Present (Save or Finalize to confirm).");
  };

  const presentCount = students.filter((s) => s.status === "present").length;
  const lateCount = students.filter((s) => s.status === "late").length;
  const absentCount = students.filter((s) => s.status === "absent").length;
  const excusedCount = students.filter((s) => s.status === "excused").length;

  const filteredStudents = students.filter(
    (s) =>
      !searchStudent ||
      s.name.toLowerCase().includes(searchStudent.toLowerCase()) ||
      s.username.toLowerCase().includes(searchStudent.toLowerCase())
  );

  const catStyle = STAFF_CATEGORY_STYLE[session.category] || STAFF_CATEGORY_STYLE.class;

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
                <span>Back to Assigned Sessions</span>
              </button>

              <span
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border",
                  catStyle.badge
                )}
              >
                <span>{formatScheduledCategoryLabel(session.category)}</span>
              </span>
            </div>

            <div>
              <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
                {session.title}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground font-medium mt-1">
                {session.subject} • {formatReadableDate(date)} • {session.startTime} – {session.endTime}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border/50">
            <Button
              type="button"
              variant="outline"
              onClick={handleMarkAllPresent}
              disabled={!canMark || isLocked || students.length === 0}
              className="rounded-full h-10 px-5 text-xs font-bold gap-1.5"
            >
              <Check className="size-3.5" />
              <span>Mark All Present</span>
            </Button>

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => saveSessionMutation.mutate(false)}
                disabled={!canMark || isLocked || saveSessionMutation.isPending || students.length === 0}
                className="rounded-full h-10 px-5 text-xs font-bold"
              >
                {canMark ? "Save Draft" : "View Only"}
              </Button>
              <Button
                type="button"
                onClick={() => setFinishConfirmOpen(true)}
                disabled={!canMark || isLocked || saveSessionMutation.isPending || students.length === 0}
                className="rounded-full h-10 px-5 text-xs font-bold gap-1.5"
              >
                {isAlreadyFinalized && !isUnlockEditing ? (
                  <>
                    <CheckCircle2 className="size-3.5" />
                    <span>Finalized</span>
                  </>
                ) : (
                  <span>Finalize Session</span>
                )}
              </Button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-primary text-primary-foreground rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between pb-3">
              <span className="px-2.5 py-0.5 rounded-full bg-primary-foreground/15 text-[11px] font-semibold tracking-wide">
                {isAlreadyFinalized ? "FINALIZED" : "LIVE ROSTER"}
              </span>
              <span className="text-xs font-medium text-primary-foreground/80 tabular-nums">
                {students.length} Students
              </span>
            </div>
            <p className="text-3xl font-bold tabular-nums mt-1">
              {presentCount + lateCount}/{students.length}
            </p>
            <p className="text-xs text-primary-foreground/80 mt-0.5">
              Checked in for this session
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-4 mt-4 border-t border-primary-foreground/20 text-center">
            <div className="bg-primary-foreground/10 rounded-xl py-2 px-1">
              <p className="text-sm font-bold tabular-nums">{presentCount}</p>
              <p className="text-[10px] text-primary-foreground/80 font-medium">Present</p>
            </div>
            <div className="bg-primary-foreground/10 rounded-xl py-2 px-1">
              <p className="text-sm font-bold tabular-nums">{lateCount}</p>
              <p className="text-[10px] text-primary-foreground/80 font-medium">Late</p>
            </div>
            <div className="bg-primary-foreground/10 rounded-xl py-2 px-1">
              <p className="text-sm font-bold tabular-nums">{absentCount}</p>
              <p className="text-[10px] text-primary-foreground/80 font-medium">Absent</p>
            </div>
            <div className="bg-primary-foreground/10 rounded-xl py-2 px-1">
              <p className="text-sm font-bold tabular-nums">{excusedCount}</p>
              <p className="text-[10px] text-primary-foreground/80 font-medium">Excused</p>
            </div>
          </div>
        </div>
      </section>

      {isAlreadyFinalized && (
        <div className="p-4 rounded-2xl bg-warm-surface border border-border text-warm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="size-5 shrink-0 text-warm" />
            <div>
              <p className="font-bold text-sm">Attendance already finalized</p>
              <p className="text-xs text-foreground/80 mt-0.5">
                Records for this session are locked.{" "}
                {canEditAttendance
                  ? "Use Unlock to edit if you need to adjust a record."
                  : "Contact an instructor or admin if a correction is needed."}
              </p>
            </div>
          </div>
          {canEditAttendance ? (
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
            <span className="text-xs font-semibold text-warm px-3 py-1 bg-background border border-border rounded-full shrink-0">
              Read Only
            </span>
          )}
        </div>
      )}

      <section className="bg-card border border-border rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
          <div>
            <h3 className="font-extrabold text-base text-foreground">Student Attendance Roster</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Select a status for each enrolled student.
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
          <DataLoader text="Loading session roster..." minHeight="min-h-[220px]" />
        ) : students.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground space-y-2">
            <Users className="size-10 mx-auto opacity-40 text-primary" />
            <p className="text-sm font-bold text-foreground">No Students Enrolled</p>
            <p className="text-xs max-w-sm mx-auto">
              There are no active student enrollments attached to this session yet.
            </p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            No students match &ldquo;{searchStudent}&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {filteredStudents.map((st, idx) => (
              <div
                key={st.studentId}
                className="flex flex-col sm:flex-row sm:items-center justify-between py-3.5 px-2 hover:bg-secondary/30 rounded-2xl transition-colors gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-black text-muted-foreground w-7 tabular-nums">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-foreground truncate">{st.name}</p>
                      {st.className && session.kind === "assessment" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary text-muted-foreground border border-border/60 shrink-0">
                          {st.className}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">@{st.username}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-center">
                  {STATUS_BUTTONS.map((btn) => (
                    <button
                      key={btn.value}
                      type="button"
                      onClick={() => handleStatusChange(st.studentId, btn.value)}
                      disabled={!canMark || isLocked}
                      className={cn(
                        "px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer",
                        st.status === btn.value
                          ? btn.activeClass
                          : "bg-secondary/70 text-muted-foreground hover:bg-secondary border border-border/60",
                        (!canMark || isLocked) && "opacity-70 cursor-not-allowed"
                      )}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={finishConfirmOpen}
        onOpenChange={setFinishConfirmOpen}
        title="Finalize Session Attendance?"
        description="Unmarked students will be automatically recorded as Absent. Once finalized, attendance records are locked."
        confirmLabel="Yes, Finalize"
        isDestructive={false}
        onConfirm={() => saveSessionMutation.mutate(true)}
      />
    </div>
  );
}

/**
 * Staff Attendance workspace following clean role separation:
 * 1) Default view lists cards for classes, exams, tests/quizzes, and assignments scheduled
 *    on the selected date that are assigned to the logged-in staff member.
 * 2) Clicking a card opens that session's dedicated attendance marking sheet.
 */
export function StaffAttendanceView() {
  const { user, hasPermission } = useAuth();
  const { selectedDate, setSelectedDate, todayDate } = useClientDateState();
  const [categoryFilter, setCategoryFilter] = React.useState<FilterCategory>("all");
  const [selectedSession, setSelectedSession] = React.useState<ScheduledAttendanceItem | null>(null);

  const canMark = hasPermission("attendance.mark") || hasPermission("attendance.create");
  const canEditAttendance = hasPermission("attendance.update");
  const hasAccess = hasPermission("attendance.view") || canMark;

  const { data: scheduledResponse, isLoading } = useQuery({
    queryKey: ["staff-scheduled-attendance", user?.id, user?.centerId, selectedDate],
    queryFn: async () => {
      const res = await fetch(`/api/v1/attendance/scheduled?date=${selectedDate}`);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message || "Failed to load scheduled sessions");
      }
      return res.json() as Promise<{ data: ScheduledResponse }>;
    },
    enabled: Boolean(hasAccess && selectedDate),
  });

  const handleDateChange = (nextDate: string) => {
    setSelectedDate(nextDate);
    setSelectedSession(null);
  };

  if (!hasAccess) {
    return (
      <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-2">
        <Users className="size-10 mx-auto text-muted-foreground" />
        <h3 className="text-lg font-bold text-foreground">Attendance access restricted</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          You don’t have permission to view or mark attendance. Ask an admin to grant access.
        </p>
      </div>
    );
  }

  if (selectedSession && selectedDate) {
    return (
      <StaffSessionMarkingSheet
        key={`${selectedSession.kind}:${selectedSession.id}:${selectedDate}`}
        session={selectedSession}
        date={selectedDate}
        canMark={canMark}
        canEditAttendance={canEditAttendance}
        onBack={() => setSelectedSession(null)}
      />
    );
  }

  const schedule = scheduledResponse?.data;
  const sessions = schedule?.sessions || [];
  const summary = schedule?.summary || {
    totalScheduled: 0,
    classesCount: 0,
    examsCount: 0,
    testsCount: 0,
    assignmentsCount: 0,
    assessmentsCount: 0,
    finalizedCount: 0,
    pendingCount: 0,
  };

  const visibleSessions = sessions.filter((item) => matchesCategoryFilter(item, categoryFilter));

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <StaffScheduleHero
        title="Assigned Attendance Sessions"
        selectedDate={selectedDate}
        todayDate={todayDate}
        onDateChange={handleDateChange}
        filterTabs={[
          { key: "all", label: "All Duties", count: summary.totalScheduled },
          { key: "class", label: "Classes", count: summary.classesCount },
          { key: "exam", label: "Exams", count: summary.examsCount },
          { key: "test", label: "Tests & Quizzes", count: summary.testsCount },
          { key: "assignment", label: "Assignments", count: summary.assignmentsCount },
        ]}
        activeFilter={categoryFilter}
        onFilterChange={setCategoryFilter}
        summaryBadgeLabel="MY SCHEDULE"
        totalScheduled={summary.totalScheduled}
        summarySubtitle={`${summary.finalizedCount} finalized • ${summary.pendingCount} remaining`}
        statTiles={[
          { label: "Classes", value: summary.classesCount },
          { label: "Assessments", value: summary.assessmentsCount },
        ]}
      />

      <section>
        {!selectedDate || isLoading ? (
          <DataLoader text="Loading assigned sessions for this date..." minHeight="min-h-[260px]" />
        ) : sessions.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-10 text-center space-y-3">
            <CalendarCheck className="size-10 mx-auto text-muted-foreground" />
            <h3 className="text-base font-bold text-foreground">
              No assigned sessions on {formatReadableDate(selectedDate)}
            </h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Pick another date above to check other days.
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
        ) : visibleSessions.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-1.5">
            <p className="text-sm font-bold text-foreground">No matching items</p>
            <p className="text-xs text-muted-foreground">
              No sessions match this category on {formatReadableDate(selectedDate)}.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleSessions.map((item) => (
              <ScheduledSessionCard
                key={`${item.kind}:${item.id}:${item.date}`}
                item={item}
                onSelect={() => setSelectedSession(item)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
