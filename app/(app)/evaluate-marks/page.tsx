"use client";

import * as React from "react";
import { TeacherHeading, TeacherLink, teacherField } from "@/components/teacher/TeacherUI";
import { useSearchParams } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { calculateGrade } from "@/modules/marks/schema";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Save, Send, CheckCircle2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { cn } from "@/lib/utils";
import { DataLoader } from "@/components/ui/data-loader";
import { useAuth } from "@/hooks/useAuth";
import { StaffEvaluateMarksView } from "@/components/staff/StaffEvaluateMarksView";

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

interface AssessmentSummary {
  id: string;
  title: string;
  totalMarks: number;
  passMark: number;
  status?: string;
}

function EvaluationGridEditor({
  assessment,
  initialEntries,
  onSaved,
  mobileCards = false,
}: {
  assessment: AssessmentSummary;
  initialEntries: GridEntry[];
  onSaved: () => void;
  mobileCards?: boolean;
}) {
  const [entries, setEntries] = React.useState<GridEntry[]>(initialEntries);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = React.useState(false);
  const inputRefs = React.useRef<Map<number, HTMLInputElement>>(new Map());

  const isAlreadyEvaluated =
    assessment.status === "completed" ||
    (initialEntries.length > 0 && initialEntries.every((e) => e.status === "submitted"));

  const saveMutation = useMutation({
    mutationFn: async (status: "draft" | "submitted") => {
      const res = await fetch("/api/v1/marks/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assessmentId: assessment.id,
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
      onSaved();
      toast.success(
        status === "submitted"
          ? "Marks submitted successfully and student records updated"
          : "Draft saved successfully"
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleScoreChange = (index: number, val: string) => {
    const num = Math.max(0, Number(val) || 0);
    setEntries((prev) => {
      const updated = [...prev];
      const entry = { ...updated[index] };
      entry.score = num;
      entry.percentage = entry.totalMarks > 0 ? Math.round((num / entry.totalMarks) * 100) : 0;
      entry.grade = calculateGrade(entry.percentage);
      updated[index] = entry;
      return updated;
    });
  };

  const toggleAbsent = (index: number) => {
    setEntries((prev) => {
      const updated = [...prev];
      const entry = { ...updated[index] };
      if (entry.attendanceStatus === "absent") {
        entry.attendanceStatus = "present";
      } else {
        entry.attendanceStatus = "absent";
        entry.score = 0;
        entry.percentage = 0;
        entry.grade = "F";
      }
      updated[index] = entry;
      return updated;
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, currentIndex: number) => {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      const nextInput = inputRefs.current.get(currentIndex + 1);
      if (nextInput) {
        nextInput.focus();
        nextInput.select();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prevInput = inputRefs.current.get(currentIndex - 1);
      if (prevInput) {
        prevInput.focus();
        prevInput.select();
      }
    }
  };

  const handleAttemptSubmit = () => {
    if (isAlreadyEvaluated) {
      toast.error("This assessment has already been evaluated and finalized.");
      return;
    }

    const unenteredPresent = entries.filter(
      (e) =>
        e.attendanceStatus === "present" &&
        (e.score === undefined || e.score === null || isNaN(Number(e.score)))
    );
    if (unenteredPresent.length > 0) {
      toast.error(
        `Please enter marks for all present students (${unenteredPresent.length} missing). You can click "Save Draft" if you wish to finish later.`
      );
      return;
    }

    const outOfBounds = entries.filter(
      (e) =>
        e.attendanceStatus === "present" &&
        (Number(e.score) < 0 || Number(e.score) > assessment.totalMarks)
    );
    if (outOfBounds.length > 0) {
      toast.error(
        `Marks must be between 0 and total marks (${assessment.totalMarks}). Please check student scores.`
      );
      return;
    }

    setConfirmSubmitOpen(true);
  };

  return (
    <Card className={cn("rounded-3xl border-border bg-card p-6 md:p-8", mobileCards && "bg-background p-4 md:p-5")}>
      {isAlreadyEvaluated && (
        <div className="mb-6 p-4 rounded-2xl bg-warm-surface border border-warm/30 text-warm dark:text-warm flex items-center gap-3">
          <CheckCircle2 className="size-5 shrink-0 text-warm" />
          <div>
            <p className="font-extrabold text-sm">Marks submitted</p>
            <p className="text-xs opacity-90 mt-0.5">
              Marks for this test are already submitted.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 mb-6 border-b border-border gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">{assessment.title}</h2>
          <p className="text-sm text-muted-foreground">
            Total Marks: {assessment.totalMarks} • Pass Mark: {assessment.passMark} • {entries.length} Students
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            className="rounded-full h-12"
            onClick={() => saveMutation.mutate("draft")}
            disabled={saveMutation.isPending}
          >
            <Save className="size-4 mr-2" />
            Save Draft
          </Button>
          <Button
            className="rounded-full h-12"
            onClick={handleAttemptSubmit}
            disabled={isAlreadyEvaluated || saveMutation.isPending}
            title={isAlreadyEvaluated ? "Assessment is already evaluated" : "Submit final marks"}
          >
            <Send className="size-4 mr-2" />
            {isAlreadyEvaluated ? "Submitted" : "Submit Marks"}
          </Button>
        </div>
      </div>

      <div className={cn("mb-4 text-sm text-muted-foreground bg-muted/40 px-4 py-2 rounded-full border border-border inline-block", mobileCards && "hidden md:inline-block")}>
        💡 Tip: Press <kbd className="font-semibold text-foreground">Enter</kbd> or <kbd className="font-semibold text-foreground">↓</kbd> to jump to the next student.
      </div>

      <div className="overflow-x-auto">
        <table className={cn("w-full text-base", mobileCards && "max-md:block")}>
          <thead className={mobileCards ? "max-md:sr-only" : undefined}>
            <tr className="border-b border-border text-muted-foreground text-left">
              <th className="pb-4 font-semibold pl-2">#</th>
              <th className="pb-4 font-semibold">Student Name</th>
              <th className="pb-4 font-semibold text-center w-28">Status</th>
              <th className="pb-4 font-semibold w-36">Marks (/ {assessment.totalMarks})</th>
              <th className="pb-4 font-semibold text-center w-24">Percentage</th>
              <th className="pb-4 font-semibold text-center w-20">Grade</th>
              <th className="pb-4 font-semibold">Remarks</th>
            </tr>
          </thead>
          <tbody className={cn("divide-y divide-border", mobileCards && "max-md:block")}>
            {entries.map((entry, idx) => {
              const isAbsent = entry.attendanceStatus === "absent";
              const isInvalid = !isAbsent && (entry.score < 0 || entry.score > entry.totalMarks);
              return (
                <tr key={entry.studentId} className={cn("transition-colors hover:bg-muted/30", mobileCards && "max-md:grid max-md:grid-cols-2 max-md:gap-2 max-md:py-4 max-md:[&>td]:p-0")}>
                  <td className={cn("py-4 pl-2 text-muted-foreground", mobileCards && "max-md:hidden")}>{idx + 1}</td>
                  <td className={cn("py-4", mobileCards && "max-md:col-span-2")}>
                    <span className="block font-semibold break-words text-foreground">{entry.studentName}</span>
                    <span className="text-xs text-muted-foreground">{entry.username}</span>
                  </td>
                  <td className="py-4 text-center">
                    <button
                      type="button"
                      onClick={() => toggleAbsent(idx)}
                      aria-label={`${entry.studentName}: ${isAbsent ? "Absent" : "Present"}`}
                      disabled={isAlreadyEvaluated}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                        isAbsent
                          ? "bg-destructive/10 text-destructive border border-destructive/30"
                          : "bg-success-surface text-success border border-success/30"
                      } ${isAlreadyEvaluated ? "opacity-70 cursor-not-allowed" : ""}`}
                    >
                      {isAbsent ? "Absent" : "Present"}
                    </button>
                  </td>
                  <td className="py-4">
                    <Input
                      ref={(el) => {
                        if (el) inputRefs.current.set(idx, el);
                        else inputRefs.current.delete(idx);
                      }}
                      type="number"
                      aria-label={`Marks for ${entry.studentName}`}
                      min={0}
                      max={entry.totalMarks}
                      disabled={isAbsent || isAlreadyEvaluated}
                      value={isAbsent ? 0 : entry.score}
                      onChange={(e) => handleScoreChange(idx, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, idx)}
                      className={cn(
                        "w-28 text-center rounded-full h-10 tabular-nums font-semibold",
                        isInvalid && "border-destructive/30 bg-destructive/10 text-destructive focus:ring-destructive/30"
                      )}
                    />
                  </td>
                  <td className={cn("py-4 text-center tabular-nums font-semibold", mobileCards && "max-md:hidden")}>
                    {entry.percentage}%
                  </td>
                  <td className={cn("py-4 text-center font-bold", mobileCards && "max-md:hidden")}>
                    <span className="inline-block size-8 rounded-full bg-secondary text-primary font-bold leading-8 text-center">
                      {entry.grade}
                    </span>
                  </td>
                  <td className={cn("py-4 pr-2", mobileCards && "max-md:col-span-2")}>
                    <Input
                      aria-label={`Note for ${entry.studentName}`}
                      placeholder="Add a note"
                      disabled={isAlreadyEvaluated}
                      value={entry.remarks || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEntries((prev) => {
                          const updated = [...prev];
                          updated[idx] = { ...updated[idx], remarks: val };
                          return updated;
                        });
                      }}
                      className="rounded-full h-10 text-sm"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Confirmation Dialog on Final Submission */}
      <ConfirmDialog
        open={confirmSubmitOpen}
        onOpenChange={setConfirmSubmitOpen}
        title="Submit marks?"
        description="Once submitted, these marks are final."
        confirmLabel="Submit marks"
        isDestructive={false}
        onConfirm={() => saveMutation.mutate("submitted")}
      />
    </Card>
  );
}

export default function EvaluateMarksPage() {
  const { user } = useAuth();
  if (!user) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  if (user?.role === "staff") {
    return <StaffEvaluateMarksView />;
  }
  return <TeacherAdminEvaluateMarksPage />;
}

function TeacherAdminEvaluateMarksPage() {
  const searchParams = useSearchParams();
  const queryAssessmentId = searchParams?.get("assessmentId") || "";
  const queryClient = useQueryClient();
  const [assessmentSelection, setAssessmentSelection] = React.useState<{
    query: string;
    id: string;
  }>({ query: queryAssessmentId, id: queryAssessmentId });
  const selectedAssessmentId =
    assessmentSelection.query === queryAssessmentId
      ? assessmentSelection.id
      : queryAssessmentId;
  const setSelectedAssessmentId = React.useCallback(
    (id: string) => setAssessmentSelection({ query: queryAssessmentId, id }),
    [queryAssessmentId]
  );

  const { data: assessmentsData } = useQuery({
    queryKey: ["my-evaluations"],
    queryFn: async () => {
      const res = await fetch("/api/v1/exams");
      if (!res.ok) throw new Error("Failed to load assessments");
      return res.json();
    },
  });

  const assessments: Array<{
    id: string;
    title: string;
    type: string;
    subject: string;
    status: string;
    totalMarks?: number;
    passMark?: number;
  }> = assessmentsData?.data || [];

  const { data: gridData, isLoading: gridLoading } = useQuery({
    queryKey: ["evaluation-grid", selectedAssessmentId],
    queryFn: async () => {
      if (!selectedAssessmentId) return null;
      const res = await fetch(`/api/v1/marks/evaluate?assessmentId=${selectedAssessmentId}`);
      if (!res.ok) throw new Error("Failed to load evaluation grid");
      return res.json();
    },
    enabled: !!selectedAssessmentId,
  });

  return (
    <div className="space-y-5">
      <section className="space-y-4">
        <TeacherHeading title="Enter marks" action={<TeacherLink href="/exams">All tests</TeacherLink>} />
        <label className="grid max-w-lg gap-1 text-sm font-medium">Test
          <select value={selectedAssessmentId} onChange={(event) => setSelectedAssessmentId(event.target.value)} className={teacherField}>
            <option value="">Choose a test</option>
            {assessments.map((item: { id: string; title: string }) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
      </section>

      {/* Grid Content */}
      {selectedAssessmentId ? (
        gridLoading ? (
          <DataLoader text="Loading marks…" minHeight="min-h-[260px]" />
        ) : !gridData?.data?.entries?.length ? (
          <div className="text-center py-12 text-muted-foreground bg-card border border-border rounded-3xl p-8">
            No students enrolled in this assessment&apos;s classes.
          </div>
        ) : (
          <EvaluationGridEditor
            key={selectedAssessmentId}
            mobileCards
            assessment={gridData.data.assessment}
            initialEntries={gridData.data.entries}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ["my-evaluations"] });
              queryClient.invalidateQueries({ queryKey: ["evaluation-grid", selectedAssessmentId] });
            }}
          />
        )
      ) : (
        <div className="text-center py-12 text-muted-foreground bg-card border border-border rounded-3xl p-8">
          Choose a test to enter marks.
        </div>
      )}
    </div>
  );
}
