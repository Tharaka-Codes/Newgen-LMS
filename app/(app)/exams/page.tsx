"use client";

import { useListFilters } from "@/components/shared/useListFilters";

import { AssignStaff } from "@/components/shared/AssignStaff";
import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWatch, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { assessmentInputSchema } from "@/core/schemas";
import { toLocalDateKey } from "@/lib/format";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { ConfirmAction, FormSheet } from "@/components/shared/FormSheet";
import { FieldWrapper, TextField } from "@/components/shared/TextField";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StateBlocks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type AssessmentFormValues = z.input<typeof assessmentInputSchema>;

interface AssessmentRow {
  id: string;
  slug: string;
  classId: string;
  classTitle: string;
  title: string;
  type: string;
  localDate: string;
  localTime: string;
  canMark: boolean;
  canAttend: boolean;
  canManage: boolean;
  marksOpen: boolean;
  maxMarks: number;
  state: string;
}

export default function ExamsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AssessmentRow | null>(null);
  const [deleting, setDeleting] = React.useState<AssessmentRow | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const query = useQuery({
    queryKey: ["assessments"],
    queryFn: async () => {
      const res = await fetch("/api/v1/assessments");
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data.assessments as AssessmentRow[];
    },
  });

  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => (await (await fetch("/api/v1/auth/me")).json()).data as { activeRole: string; centerTimezone: string },
  });
  const teacher = me.data?.activeRole === "teacher";
  const classesQuery = useQuery({
    enabled: teacher,
    queryKey: ["classes-picker"],
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data.classes as Array<{ id: string; title: string }>;
    },
  });

  const form = useForm<AssessmentFormValues>({
    resolver: zodResolver(assessmentInputSchema),
    defaultValues: {
      classId: "",
      title: "",
      type: "test",
      localDate: toLocalDateKey(new Date(), me.data?.centerTimezone),
      localTime: "09:00",
      maxMarks: 100,
    },
  });
  const fields = useWatch({ control: form.control });

  function openCreate() {
    setEditing(null);
    form.reset({
      classId: classesQuery.data?.[0]?.id ?? "",
      title: "",
      type: "test",
      localDate: toLocalDateKey(new Date(), me.data?.centerTimezone),
      localTime: "09:00",
      maxMarks: 100,
    });
    setOpen(true);
  }

  function openEdit(a: AssessmentRow) {
    setEditing(a);
    form.reset({
      classId: a.classId,
      title: a.title,
      type: a.type as AssessmentFormValues["type"],
      localDate: a.localDate,
      localTime: a.localTime,
      maxMarks: a.maxMarks,
    });
    setOpen(true);
  }

  async function onSubmit(values: AssessmentFormValues) {
    const url = editing ? `/api/v1/assessments/${editing.id}` : "/api/v1/assessments";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || "Could not save test.");
      return;
    }
    toast.success(editing ? "Test updated" : "Test created");
    setOpen(false);
    await qc.invalidateQueries({ queryKey: ["assessments"] });
  }

  async function handleDelete() {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/v1/assessments/${deleting.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Could not delete test.");
        return;
      }
      toast.success("Test archived");
      setDeleting(null);
      await qc.invalidateQueries({ queryKey: ["assessments"] });
    } finally {
      setIsDeleting(false);
    }
  }

  const toneForState = (s: string) =>
    s === "published" ? "success" : s === "draft" || s === "ready" ? "warning" : "neutral";

  const list = useListFilters(query.data, "tests and exams", s => s.title + " " + s.localDate + " " + s.localTime, {
    classes: s => s.classTitle, types: s => s.type, statuses: s => s.state,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tests & Exams"
        action={
          teacher && <ActionButton intent="primary" onClick={openCreate}>
            Add test
          </ActionButton>
        }
      />
      {list.controls}

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}

      {query.data && query.data.length === 0 && (
        <EmptyState
          title="No tests yet"
          description={teacher ? "Schedule a quiz, test, or exam." : "Tests will appear here when assigned."}
          imageSrc="/images/lms/empty-checklist.png"
          action={
            teacher && <ActionButton intent="primary" onClick={openCreate}>
              Add test
            </ActionButton>
          }
        />
      )}

      {query.data && list.items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.items.map((a) => (
            <DataCard
              key={a.id}
              title={a.title}
              meta={`${a.classTitle} • ${a.localDate} · ${a.localTime}`}
              highlight={`Max ${a.maxMarks} marks`}
              status={<StatusText tone={toneForState(a.state)}>{a.state}</StatusText>}
              actions={
                <>
                  {a.canMark && <ActionButton intent="primary" asChild>
                    <Link href={`/evaluate-marks?assessmentId=${a.id}`}>
                      {a.state === "published" ? "Results" : a.marksOpen ? "Enter marks" : "View test"}
                    </Link>
                  </ActionButton>}
                  {a.canAttend && <ActionButton intent="neutral" asChild>
                    <Link href={`/attendance?assessmentId=${a.id}`}>Attendance</Link>
                  </ActionButton>}
                  {a.canManage && <AssignStaff type="assessment" id={a.id} title={a.title} />}
                  {a.canManage && a.state !== "published" && <>
                  {a.state === "scheduled" &&
                  <ActionButton intent="edit" onClick={() => openEdit(a)}>
                    Edit
                  </ActionButton>}
                  <ActionButton intent="destructive" onClick={() => setDeleting(a)}>
                    Delete
                  </ActionButton></>}
                </>
              }
            />
          ))}
        </div>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Edit test" : "Add test"}
        footer={
          <>
            <ActionButton intent="neutral" onClick={() => setOpen(false)}>
              Cancel
            </ActionButton>
            <ActionButton
              intent={editing ? "edit" : "primary"}
              loading={form.formState.isSubmitting}
              onClick={form.handleSubmit(onSubmit)}
            >
              {editing ? "Save changes" : "Add test"}
            </ActionButton>
          </>
        }
      >
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldWrapper
            id="test-class"
            label="Class"
            required
            error={form.formState.errors.classId?.message}
          >
            <Select
              disabled={!!editing}
              value={fields.classId}
              onValueChange={(v) => form.setValue("classId", v, { shouldValidate: true })}
            >
              <SelectTrigger id="test-class" className="h-12 w-full rounded-2xl border-input bg-card px-4 text-base">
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
          </FieldWrapper>

          <TextField
            id="test-title"
            label="Title"
            placeholder="e.g. Unit 1 Quiz"
            required
            error={form.formState.errors.title?.message}
            {...form.register("title")}
          />

          <FieldWrapper id="test-type" label="Type">
            <Select
              value={fields.type}
              onValueChange={(v) =>
                form.setValue("type", v as AssessmentFormValues["type"])
              }
            >
              <SelectTrigger id="test-type" className="h-12 w-full rounded-2xl border-input bg-card px-4 text-base">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="quiz">Quiz</SelectItem>
                <SelectItem value="test">Test</SelectItem>
                <SelectItem value="exam">Exam</SelectItem>
                <SelectItem value="paper">Paper</SelectItem>
                <SelectItem value="assignment">Assignment</SelectItem>
              </SelectContent>
            </Select>
          </FieldWrapper>

          <div className="grid grid-cols-2 gap-3">
            <TextField
              id="test-date"
              type="date"
              label="Date"
              required
              error={form.formState.errors.localDate?.message}
              {...form.register("localDate")}
            />
            <TextField id="test-time" type="time" label="Start time" required
              error={form.formState.errors.localTime?.message} {...form.register("localTime")} />
            <TextField
              id="test-max"
              type="number"
              label="Max marks"
              min={1}
              max={1000}
              required
              error={form.formState.errors.maxMarks?.message as string | undefined}
              {...form.register("maxMarks")}
            />
          </div>
        </form>
      </FormSheet>

      <ConfirmAction
        open={Boolean(deleting)}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete ${deleting?.title}?`}
        description="This archives the test and hides it from active lists."
        confirmLabel="Delete"
        loading={isDeleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
