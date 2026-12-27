"use client";

import { useListFilters } from "@/components/shared/useListFilters";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toLocalDateKey, formatLocalDate } from "@/lib/format";
import { ActionButton } from "@/components/shared/ActionButton";
import { PageHeader, StatusText } from "@/components/shared/DataCard";
import { ConfirmAction } from "@/components/shared/FormSheet";
import { EmptyState, LoadingState } from "@/components/shared/StateBlocks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type AttStatus = "present" | "late" | "absent" | "excused" | "unmarked";

interface RosterRow {
  studentId: string;
  displayName: string;
  admissionNumber: string;
  status: AttStatus;
  note: string;
}

const CHOICES: Array<{ value: AttStatus; label: string }> = [
  { value: "present", label: "Present" },
  { value: "late", label: "Late" },
  { value: "absent", label: "Absent" },
  { value: "excused", label: "Excused" },
];

function getRecentScheduledDates(
  todayKey: string,
  schedule: Array<{ dayOfWeek: number }>,
  specialDates: string[] = []
): string[] {
  const days = new Set(schedule.map((s) => s.dayOfWeek));
  const special = new Set(specialDates);
  const [y, m, d] = todayKey.split("-").map(Number);
  const results: string[] = [];
  for (let offset = 0; offset <= 28 && results.length < 6; offset++) {
    const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) - offset));
    const key = dt.toISOString().slice(0, 10);
    if (days.has(dt.getUTCDay()) || special.has(key)) {
      results.push(key);
    }
  }
  return results;
}

export default function AttendancePage() {
  const params = useSearchParams();
  return <AttendanceEditor key={params.toString()} />;
}

function AttendanceEditor() {
  const sp = useSearchParams();
  const qc = useQueryClient();

  const examId = sp.get("assessmentId");
  const [selectedClassId, setSelectedClassId] = React.useState(sp.get("classId") || "");
  const [localDate, setLocalDate] = React.useState(sp.get("date") || toLocalDateKey());
  const [draftEdits, setDraftEdits] = React.useState<Record<string, AttStatus>>({});
  const [saving, setSaving] = React.useState(false);
  const [confirmFinalizeOpen, setConfirmFinalizeOpen] = React.useState(false);

  const classesQuery = useQuery({
    enabled: !examId,
    queryKey: ["classes-picker"],
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      const json = await res.json();
      return (json.data?.classes ?? []) as Array<{ id: string; title: string }>;
    },
  });

  const classId = examId || selectedClassId || classesQuery.data?.[0]?.id || "";
  const setClassId = (id: string) => {
    setSelectedClassId(id);
    setDraftEdits({});
  };

  const handleDateChange = (nextDate: string) => {
    setLocalDate(nextDate);
    setDraftEdits({});
  };

  const attQuery = useQuery({
    queryKey: ["attendance", classId, localDate],
    enabled: Boolean(classId),
    queryFn: async () => {
      const res = await fetch(
        `/api/v1/attendance?${examId ? "assessmentId" : "classId"}=${encodeURIComponent(classId)}&localDate=${encodeURIComponent(localDate)}`
      );
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data as {
        localDate: string;
        session: { id: string; state: string; revision: number } | null;
        roster: RosterRow[];
        canOpenMarks: boolean;
        isScheduledDay: boolean;
        isFutureDate: boolean;
        todayKey: string;
        scheduleSummary: string;
        schedule?: Array<{ dayOfWeek: number }>;
        specialDates?: string[];
      };
    },
  });

  const isLocked = attQuery.data?.session?.state === "finalized";
  const isScheduledDay = attQuery.data?.isScheduledDay ?? false;
  const isFutureDate = attQuery.data?.isFutureDate ?? false;
  const canEdit = !isLocked && isScheduledDay && !isFutureDate;
  const todayKey = attQuery.data?.todayKey ?? toLocalDateKey();

  const recentDates = React.useMemo(
    () =>
      getRecentScheduledDates(
        todayKey,
        attQuery.data?.schedule ?? [],
        attQuery.data?.specialDates ?? []
      ),
    [todayKey, attQuery.data?.schedule, attQuery.data?.specialDates]
  );

  const rows: RosterRow[] = (attQuery.data?.roster ?? []).map((r) => ({
    ...r,
    status: isLocked ? r.status : draftEdits[r.studentId] ?? r.status,
  }));

  function setStudentStatus(studentId: string, status: AttStatus) {
    if (!canEdit) return;
    setDraftEdits((prev) => ({ ...prev, [studentId]: status }));
  }

  function markAllUnmarkedPresent() {
    if (!canEdit) return;
    setDraftEdits((prev) => {
      const next = { ...prev };
      for (const r of list.items) {
        if (r.status === "unmarked") next[r.studentId] = "present";
      }
      return next;
    });
  }

  async function save(state: "draft" | "finalized") {
    if (!classId || rows.length === 0 || !canEdit) return;
    setSaving(true);
    try {
      const res = await fetch("/api/v1/attendance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetType: examId ? "assessment_session" : "class",
          targetId: classId,
          localDate: attQuery.data?.localDate ?? localDate,
          occurrenceKey: attQuery.data?.localDate ?? localDate,
          state,
          expectedRevision: attQuery.data?.session?.revision,
          entries: rows.map((r) => ({
            studentId: r.studentId,
            status: r.status,
            note: r.note,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not save attendance.");
        return;
      }
      setDraftEdits({});
      setConfirmFinalizeOpen(false);
      toast.success(
        state === "finalized"
          ? "Attendance finalized and locked"
          : "Draft saved"
      );
      if (examId) await qc.invalidateQueries({ queryKey: ["assessment-detail", examId] });
      await qc.invalidateQueries({ queryKey: ["attendance", classId, localDate] });
    } finally {
      setSaving(false);
    }
  }

  const unmarkedCount = rows.filter((r) => r.status === "unmarked").length;
  const presentCount = rows.filter((r) => r.status === "present").length;
  const absentCount = rows.filter((r) => r.status === "absent").length;

  const list = useListFilters(rows, "students", s => s.displayName + " " + s.admissionNumber, {
    statuses: s => s.status,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        subtitle={attQuery.data?.scheduleSummary || undefined}
        action={
          attQuery.data?.session ? (
            <StatusText tone={isLocked ? "success" : "warning"}>
              {isLocked ? "Finalized & locked" : "Draft"}
            </StatusText>
          ) : undefined
        }
      />

      {!examId && <div className="grid gap-3 sm:grid-cols-2 max-w-2xl">
        <Select value={classId} onValueChange={setClassId}>
          <SelectTrigger className="h-12 w-full rounded-2xl border-input bg-card px-4 text-base">
            <SelectValue placeholder="Choose a class" />
          </SelectTrigger>
          <SelectContent>
            {(classesQuery.data ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <input
          type="date"
          max={todayKey}
          value={localDate}
          onChange={(e) => handleDateChange(e.target.value)}
          className="h-12 rounded-2xl border border-input bg-card px-4 text-base"
        />
      </div>}

      {/* Quick-pick recent scheduled class dates */}
      {!examId && recentDates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-muted-foreground">
            Class days:
          </span>
          {recentDates.map((d) => {
            const active = d === localDate;
            return (
              <button
                key={d}
                type="button"
                onClick={() => handleDateChange(d)}
                className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary"
                }`}
              >
                {d === todayKey ? `Today (${formatLocalDate(d)})` : formatLocalDate(d)}
              </button>
            );
          })}
        </div>
      )}

      {examId && isLocked && attQuery.data?.canOpenMarks && (
        <ActionButton asChild>
          <Link href={`/evaluate-marks?assessmentId=${encodeURIComponent(examId)}`}>Open marks</Link>
        </ActionButton>
      )}
      {/* Warnings / Lock banners */}
      {!attQuery.isLoading && isLocked && (
        <div
          role="status"
          className="rounded-2xl border border-primary/30 bg-primary-soft px-4 py-3 text-base font-medium text-foreground"
        >
          Attendance for <strong>{formatLocalDate(attQuery.data?.localDate ?? localDate)}</strong> has already been finalized and locked. It cannot be changed.
        </div>
      )}

      {!attQuery.isLoading && !isLocked && isFutureDate && (
        <div
          role="alert"
          className="rounded-2xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-base font-medium text-destructive"
        >
          Cannot mark attendance for a future date. Select today or a past scheduled class day.
        </div>
      )}

      {attQuery.isError && <p role="alert">Attendance is unavailable for this selection.</p>}
      {attQuery.isSuccess && !isLocked && !isFutureDate && !isScheduledDay && classId && (
        <div
          role="alert"
          className="rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3 text-base font-medium text-foreground"
        >
          This class is not scheduled on <strong>{formatLocalDate(attQuery.data?.localDate ?? localDate)}</strong>. Pick one of the scheduled class days above to mark attendance.
        </div>
      )}

      {attQuery.isLoading && <LoadingState rows={3} />}

      {!attQuery.isError && !attQuery.isLoading && rows.length === 0 && (
        <EmptyState
          title="No students on this roster"
          description="Check the class and date, or ask the teacher to check enrollment."
          imageSrc="/images/lms/empty-checklist.png"
        />
      )}

      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-border bg-card p-4">
            <div className="flex flex-wrap gap-4 text-base font-medium">
              <span className="text-primary">Present: {presentCount}</span>
              <span className="text-destructive">Absent: {absentCount}</span>
              <span className="text-muted-foreground">Unmarked: {unmarkedCount}</span>
            </div>
            {canEdit && (
              <ActionButton intent="neutral" onClick={markAllUnmarkedPresent}>
                {list.active ? "Mark shown present" : "Mark all present"}
              </ActionButton>
            )}
          </div>

          <div className="space-y-3">
            {list.controls}
            {list.items.map((r) => (
              <div
                key={r.studentId}
                className="flex flex-col gap-3 rounded-[20px] border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-[1.125rem] font-semibold text-foreground">
                    {r.displayName}
                  </p>
                  <p className="text-sm text-muted-foreground">#{r.admissionNumber}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {CHOICES.map((c) => {
                    const selected = r.status === c.value;
                    const activeClass =
                      c.value === "absent"
                        ? "bg-destructive text-destructive-foreground border-transparent"
                        : c.value === "present"
                        ? "bg-primary text-primary-foreground border-transparent"
                        : "bg-edit text-edit-foreground border-transparent";
                    return (
                      <button
                        key={c.value}
                        type="button"
                        disabled={!canEdit}
                        aria-pressed={selected}
                        onClick={() => setStudentStatus(r.studentId, c.value)}
                        className={`min-h-11 rounded-full border px-4 text-base font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                          selected
                            ? activeClass
                            : "border-border bg-background text-foreground hover:bg-secondary"
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {canEdit && (
            <div className="sticky bottom-20 lg:bottom-4 z-20 flex flex-wrap justify-end gap-3 rounded-[20px] border border-border bg-card/95 p-4 shadow-sm backdrop-blur">
              <ActionButton intent="edit" loading={saving} onClick={() => save("draft")}>
                Save draft
              </ActionButton>
              <ActionButton
                intent="primary"
                loading={saving}
                onClick={() => setConfirmFinalizeOpen(true)}
              >
                Finish attendance
              </ActionButton>
            </div>
          )}
        </>
      )}

      <ConfirmAction
        open={confirmFinalizeOpen}
        onOpenChange={(v) => {
          if (!saving) setConfirmFinalizeOpen(v);
        }}
        title="Finalize attendance?"
        description={`Once finalized for ${formatLocalDate(attQuery.data?.localDate ?? localDate)}, attendance is locked and cannot be changed again.`}
        confirmLabel="Yes, finalize"
        intent="primary"
        loading={saving}
        onConfirm={() => save("finalized")}
      />
    </div>
  );
}
