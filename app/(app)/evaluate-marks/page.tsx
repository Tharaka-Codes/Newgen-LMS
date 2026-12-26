"use client";

import { useListFilters } from "@/components/shared/useListFilters";

import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmAction } from "@/components/shared/FormSheet";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ActionButton } from "@/components/shared/ActionButton";
import { PageHeader, StatusText } from "@/components/shared/DataCard";
import { EmptyState, LoadingState } from "@/components/shared/StateBlocks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface MarkRow {
  studentId: string;
  displayName: string;
  admissionNumber: string;
  resultState: "unmarked" | "scored" | "absent" | "excused";
  score: number | null;
  remarks: string;
}

export default function EvaluateMarksPage() {
  const sp = useSearchParams();
  const qc = useQueryClient();

  const [selectedAssessmentId, setSelectedAssessmentId] = React.useState(
    sp.get("assessmentId") || ""
  );
  const [draftEdits, setDraftEdits] = React.useState<Record<string, Partial<MarkRow>>>({});
  const [createNotice, setCreateNotice] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);

  const listQuery = useQuery({
    queryKey: ["assessments", "marks"],
    queryFn: async () => {
      const res = await fetch("/api/v1/assessments?action=marks");
      const json = await res.json();
      return (json.data?.assessments ?? []) as Array<{
        id: string;
        title: string;
        classTitle: string;
        maxMarks: number;
      }>;
    },
  });

  const assessmentId = selectedAssessmentId || listQuery.data?.[0]?.id || "";
  const setAssessmentId = (id: string) => {
    setSelectedAssessmentId(id);
    setDraftEdits({});
  };

  const detailQuery = useQuery({
    queryKey: ["assessment-detail", assessmentId],
    enabled: Boolean(assessmentId),
    refetchOnWindowFocus: false,
    refetchInterval: query => {
      const test = query.state.data?.assessment;
      return test?.canMarkLater ? 15000 : false;
    },
    queryFn: async () => {
      const res = await fetch(`/api/v1/assessments/${encodeURIComponent(assessmentId)}`);
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data as {
        assessment: {
          id: string;
          title: string;
          classTitle: string;
          maxMarks: number;
          state: string;
          sessionId: string | null;
          canEdit: boolean;
          canMarkLater: boolean;
          canPublish: boolean;
          canExport: boolean;
          revision: number;
          localDate: string;
          localTime: string;
          scheduledAt: string;
        };
        roster: MarkRow[];
      };
    },
  });

  const test = detailQuery.data?.assessment;
  const editable = test?.canEdit && test.state !== "published";
  const dirty = Object.keys(draftEdits).length > 0;
  const rows: MarkRow[] = (detailQuery.data?.roster ?? []).map((r) => ({
    ...r,
    ...(draftEdits[r.studentId] ?? {}),
  }));

  const maxMarks = detailQuery.data?.assessment.maxMarks ?? 100;

  function updateRow(studentId: string, patch: Partial<MarkRow>) {
    setDraftEdits((prev) => ({
      ...prev,
      [studentId]: { ...(prev[studentId] ?? {}), ...patch },
    }));
  }

  async function saveDraft() {
    if (!assessmentId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/assessments/${assessmentId}/marks`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          assessmentId,
          expectedRevision: test?.revision,
          assessmentSessionId: detailQuery.data?.assessment.sessionId ?? undefined,
          entries: rows.map((r) => ({
            studentId: r.studentId,
            resultState: r.resultState,
            score: r.resultState === "scored" ? r.score : null,
            remarks: r.remarks,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not save marks.");
        return;
      }
      toast.success("Draft saved");
      setDraftEdits({});
      await qc.invalidateQueries({ queryKey: ["assessments"] });
      await qc.invalidateQueries({ queryKey: ["assessment-detail", assessmentId] });
    } finally {
      setSaving(false);
    }
  }

  async function publishResults() {
    if (!assessmentId) return;
    setPublishing(true);
    try {
      const res = await fetch(`/api/v1/assessments/${assessmentId}/publish`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ expectedRevision: test?.revision, createNotice }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not publish marks.");
        return;
      }
      toast.success(json.data.noticeCreated ? "Results published and notice posted" : "Results published");
      for (const key of ["students", "analysis", "student-analysis-self", "class-tests"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
      await qc.invalidateQueries({ queryKey: ["assessment-detail", assessmentId] });
      await qc.invalidateQueries({ queryKey: ["assessments"] });
    } finally {
      setConfirming(false);
      setPublishing(false);
    }
  }

  const list = useListFilters(rows, "students", s => s.displayName + " " + s.admissionNumber, {
    results: s => s.resultState,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={test?.state === "published" ? "Results" : "Marks"}
        action={
          detailQuery.data?.assessment ? (
            <div className="flex flex-wrap items-center gap-2">
              <StatusText
                tone={detailQuery.data.assessment.state === "published" ? "success" : "warning"}
              >
                {detailQuery.data.assessment.state}
              </StatusText>
              {test?.canExport && <ActionButton intent="neutral" asChild>
                <a href={`/api/v1/exports/marks?assessmentId=${assessmentId}`}>Export CSV</a>
              </ActionButton>}
            </div>
          ) : undefined
        }
      />

      <div className="max-w-md">
        <Select disabled={saving || publishing} value={assessmentId} onValueChange={setAssessmentId}>
          <SelectTrigger className="h-12 w-full rounded-2xl border-input bg-card px-4 text-base">
            <SelectValue placeholder="Choose a test" />
          </SelectTrigger>
          <SelectContent>
            {(listQuery.data ?? []).map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.title} ({a.classTitle})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {detailQuery.isLoading && <LoadingState rows={3} />}

      {detailQuery.isError && <p role="alert">This test is unavailable.</p>}
      {test?.state === "published" && <p>Published marks are locked.</p>}
      {test?.canMarkLater && <p>Marks open on {test.localDate} at {test.localTime} (center time).</p>}
      {!assessmentId && !listQuery.isLoading && <EmptyState title="No tests assigned" />}
      {test && rows.length === 0 && (
        <EmptyState
          title="No students enrolled"
          description="Enroll students in this class before entering marks."
          imageSrc="/images/lms/empty-checklist.png"
        />
      )}

      {rows.length > 0 && (
        <>
          <div className="space-y-3">
            {list.controls}
            {list.items.map((r) => (
              <div
                key={r.studentId}
                className="flex flex-col gap-3 rounded-[20px] border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-[1.125rem] font-semibold text-foreground">{r.displayName}</p>
                  <p className="text-sm text-muted-foreground">#{r.admissionNumber}</p>
                </div>
                <fieldset disabled={!editable || saving || publishing} className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={maxMarks}
                    placeholder={`0–${maxMarks}`}
                    disabled={r.resultState === "absent" || r.resultState === "excused"}
                    value={r.score ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateRow(r.studentId, {
                        score: val === "" ? null : Number(val),
                        resultState: val === "" ? "unmarked" : "scored",
                      });
                    }}
                    className="h-12 w-28 rounded-2xl border border-input bg-background px-3 text-[1.125rem] font-semibold"
                  />
                  <span className="text-base text-muted-foreground">/ {maxMarks}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateRow(r.studentId, {
                        resultState: r.resultState === "absent" ? "unmarked" : "absent",
                        score: null,
                      })
                    }
                    className={`min-h-11 rounded-full border px-4 text-base font-semibold ${
                      r.resultState === "absent"
                        ? "border-transparent bg-destructive text-destructive-foreground"
                        : "border-border bg-card text-foreground"
                    }`}
                  >
                    Absent
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateRow(r.studentId, {
                        resultState: r.resultState === "excused" ? "unmarked" : "excused",
                        score: null,
                      })
                    }
                    className={`min-h-11 rounded-full border px-4 text-base font-semibold ${
                      r.resultState === "excused"
                        ? "border-transparent bg-edit text-edit-foreground"
                        : "border-border bg-card text-foreground"
                    }`}
                  >
                    Excused
                  </button>
                </fieldset>
              </div>
            ))}
          </div>

          {editable && <div className="sticky bottom-20 lg:bottom-4 z-20 flex flex-wrap justify-end gap-3 rounded-[20px] border border-border bg-card/95 p-4 shadow-sm backdrop-blur">
            <ActionButton intent="edit" disabled={publishing} loading={saving} onClick={saveDraft}>
              Save draft
            </ActionButton>
            {test?.canPublish && <ActionButton intent="primary" disabled={dirty || saving} loading={publishing} onClick={() => { setCreateNotice(false); setConfirming(true); }}>
              Publish results
            </ActionButton>}
            {dirty && <p>Save the draft first.</p>}
          </div>}
          <ConfirmAction open={confirming} onOpenChange={setConfirming} title="Publish results?"
            description="Students will see their marks. You cannot change them after publishing."
            onConfirm={publishResults} intent="primary" confirmLabel="Publish" loading={publishing}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
              <Checkbox checked={createNotice} disabled={publishing}
                onCheckedChange={value => setCreateNotice(value === true)} />
              Also create a notice for the students
            </label>
          </ConfirmAction>
        </>
      )}
    </div>
  );
}
