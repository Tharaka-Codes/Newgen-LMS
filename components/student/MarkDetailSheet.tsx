"use client";

import { StudentDetail } from "./StudentDetail";
import { studentDate } from "./StudentUI";

export interface StudentMarkItem {
  id: string;
  title: string;
  date: string;
  subject: string;
  class: string;
  type: string;
  score: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  attendanceStatus: string;
  evaluatedBy?: string;
  remarks?: string;
}

export function MarkDetailSheet({ mark, open, onOpenChange }: {
  mark: StudentMarkItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!mark) return null;
  const isAbsent = mark.attendanceStatus === "absent";

  return (
    <StudentDetail title={mark.title} description={[mark.subject, studentDate(mark.date)].filter(Boolean).join(" · ")} open={open} onOpenChange={onOpenChange}>
      <div className="rounded-2xl bg-secondary p-4 sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">Result</p>
        <p className="mt-1 text-2xl sm:text-3xl font-bold text-primary tabular-nums">
          {isAbsent ? "Absent" : (
            <>
              {mark.score} <span className="text-lg font-medium">/ {mark.totalMarks}</span>
              {Number.isFinite(mark.percentage) ? <span className="ml-2 text-base font-semibold text-secondary-foreground">({mark.percentage}%)</span> : null}
            </>
          )}
        </p>
      </div>
      <dl className="mt-4 divide-y text-sm">
        {mark.grade && !isAbsent && (
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Grade</dt>
            <dd className="font-semibold text-right">{mark.grade}</dd>
          </div>
        )}
        {mark.class && (
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Class</dt>
            <dd className="font-medium text-right break-words">{mark.class}</dd>
          </div>
        )}
        {mark.attendanceStatus && (
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Attendance</dt>
            <dd className="font-medium text-right capitalize">{mark.attendanceStatus}</dd>
          </div>
        )}
        {mark.evaluatedBy && (
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Evaluator</dt>
            <dd className="font-medium text-right break-words">{mark.evaluatedBy}</dd>
          </div>
        )}
      </dl>
      {mark.remarks && (
        <div className="mt-4 rounded-xl border bg-card p-4 text-sm">
          <h3 className="font-semibold">Remarks</h3>
          <p className="mt-1 leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">{mark.remarks}</p>
        </div>
      )}
    </StudentDetail>
  );
}
