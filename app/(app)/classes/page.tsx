"use client";

import { useListFilters } from "@/components/shared/useListFilters";

import { AssignStaff } from "@/components/shared/AssignStaff";
import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWatch, useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { classInputSchema } from "@/core/schemas";
import { DAYS_OF_WEEK, formatScheduleSummary } from "@/lib/format";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader } from "@/components/shared/DataCard";
import { ConfirmAction, FormSheet } from "@/components/shared/FormSheet";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldWrapper, TextField } from "@/components/shared/TextField";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StateBlocks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ClassFormValues = z.input<typeof classInputSchema>;

interface ClassRow {
  id: string;
  slug: string;
  title: string;
  subjectId: string;
  subjectName: string;
  teacherName: string;
  grade: number;
  term: string;
  room: string;
  rankingsEnabled: boolean;
  studentCount: number;
  schedule: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
}

export default function ClassesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ClassRow | null>(null);
  const [deleting, setDeleting] = React.useState<ClassRow | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data.classes as ClassRow[];
    },
  });

  const subjectsQuery = useQuery({
    queryKey: ["subjects-picker"],
    staleTime: 0,
    queryFn: async () => {
      const res = await fetch("/api/v1/subjects");
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data.subjects as Array<{ id: string; name: string; code: string; grades: number[] }>;
    },
  });

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/v1/auth/me");
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data as { activeRole: string };
    },
  });

  const role = meQuery.data?.activeRole ?? null;
  const canManage =
    meQuery.isSuccess &&
    role !== null &&
    role === "teacher";

  const form = useForm<ClassFormValues>({
    resolver: zodResolver(classInputSchema),
    defaultValues: {
      subjectId: "",
      title: "",
      grade: 10,
      term: "2026 Term 1",
      room: "",
      rankingsEnabled: false,
      schedule: [{ dayOfWeek: 1, startTime: "15:30", endTime: "17:00" }],
    },
  });
  const fields = useWatch({ control: form.control });

  const scheduleFields = useFieldArray({
    control: form.control,
    name: "schedule",
  });

  function openCreate() {
    if (!subjectsQuery.data?.length) {
      toast.error("Ask your center to assign a subject first.");
      return;
    }
    setEditing(null);
    form.reset({
      subjectId: subjectsQuery.data[0].id,
      enrollGrade: false,
      title: "",
      grade: subjectsQuery.data[0].grades.includes(10) ? 10 : subjectsQuery.data[0].grades[0] ?? 10,
      term: "2026 Term 1",
      room: "",
      rankingsEnabled: false,
      schedule: [{ dayOfWeek: 1, startTime: "15:30", endTime: "17:00" }],
    });
    setOpen(true);
  }

  function openEdit(c: ClassRow) {
    setEditing(c);
    form.reset({
      subjectId: c.subjectId,
      title: c.title,
      grade: c.grade,
      term: c.term,
      room: c.room,
      rankingsEnabled: c.rankingsEnabled,
      schedule: c.schedule,
    });
    setOpen(true);
  }

  async function onSubmit(values: ClassFormValues) {
    const subject = subjectsQuery.data?.find(s => s.id === values.subjectId);
    if (subject && !subject.grades.includes(Number(values.grade))) {
      form.setError("grade", { message: `${subject.name} is not available for Grade ${values.grade}.` }, { shouldFocus: true });
      return;
    }
    const url = editing ? `/api/v1/classes/${editing.id}` : "/api/v1/classes";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    const json = await res.json();
    if (!res.ok) {
      if (json.error?.fieldErrors?.grade) form.setError("grade", { message: json.error.fieldErrors.grade });
      toast.error(json?.error?.message || "Could not save class.");
      return;
    }
    toast.success(editing ? "Class updated" : values.enrollGrade ? `Class added · ${json.data.enrolledCount} enrolled` : "Class added");
    await qc.invalidateQueries({ queryKey: ["students"] });
    setOpen(false);
    await qc.invalidateQueries({ queryKey: ["classes-picker"] });
    await qc.invalidateQueries({ queryKey: ["classes"] });
  }

  async function handleDelete() {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/v1/classes/${deleting.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Could not delete class.");
        return;
      }
      toast.success("Class archived");
      setDeleting(null);
      await qc.invalidateQueries({ queryKey: ["students"] });
      await qc.invalidateQueries({ queryKey: ["classes-picker"] });
      await qc.invalidateQueries({ queryKey: ["classes"] });
    } finally {
      setIsDeleting(false);
    }
  }

  const list = useListFilters(classesQuery.data, "classes", s => s.title + " " + s.teacherName + " " + s.room + " " + formatScheduleSummary(s.schedule), {
    grades: s => "Grade " + s.grade, subjects: s => s.subjectName, days: s => s.schedule.map(slot => DAYS_OF_WEEK[slot.dayOfWeek]),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes"
        action={
          canManage ? (
            <ActionButton intent="primary" onClick={openCreate}>
              Add class
            </ActionButton>
          ) : undefined
        }
      />
      {canManage && subjectsQuery.data?.length === 0 && <p>Ask your center to assign a subject before adding a class.</p>}
      {list.controls}

      {classesQuery.isLoading && <LoadingState />}
      {classesQuery.isError && <ErrorState onRetry={() => classesQuery.refetch()} />}

      {classesQuery.data && classesQuery.data.length === 0 && (
        <EmptyState
          title="No classes yet"
        />
      )}

      {classesQuery.data && list.items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.items.map((c) => (
            <DataCard
              key={c.id}
              title={c.title}
              meta={`${c.teacherName} · ${formatScheduleSummary(c.schedule)}`}
              highlight={
                role !== "student"
                  ? `${c.studentCount} student${c.studentCount === 1 ? "" : "s"}`
                  : `Grade ${c.grade}`
              }
              actions={
                <>
                  <ActionButton intent="neutral" asChild>
                    <Link href={`/classes/${c.slug}`}>
                      {canManage ? "Students" : "Open"}
                    </Link>
                  </ActionButton>
                  {canManage && (
                    <>
                      <AssignStaff type="class" id={c.id} title={c.title} />
                      <ActionButton intent="edit" onClick={() => openEdit(c)}>
                        Edit
                      </ActionButton>
                      <ActionButton intent="destructive" onClick={() => setDeleting(c)}>
                        Delete
                      </ActionButton>
                    </>
                  )}
                </>
              }
            />
          ))}
        </div>
      )}

      <FormSheet
        open={canManage && open}
        onOpenChange={setOpen}
        title={editing ? "Edit class" : "Add class"}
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
              {editing ? "Save changes" : "Add class"}
            </ActionButton>
          </>
        }
      >
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldWrapper
            id="class-subject"
            label="Subject"
            required
            error={form.formState.errors.subjectId?.message}
          >
            <Select
              value={fields.subjectId}
              onValueChange={(v) => form.setValue("subjectId", v, { shouldValidate: true })}
            >
              <SelectTrigger id="class-subject" className="h-12 w-full rounded-2xl border-input bg-card px-4 text-base">
                <SelectValue placeholder="Choose a subject" />
              </SelectTrigger>
              <SelectContent>
                {(subjectsQuery.data ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id} className="text-base">
                    {s.name} ({s.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldWrapper>

          <TextField
            id="class-title"
            label="Class name"
            placeholder="e.g. Grade 10 Maths - Group A"
            required
            error={form.formState.errors.title?.message}
            {...form.register("title")}
          />

          <div className="grid grid-cols-2 gap-3">
            <TextField
              id="class-grade"
              type="number"
              label="Grade"
              min={1}
              max={13}
              required
              error={form.formState.errors.grade?.message as string | undefined}
              {...form.register("grade", { onChange: () => form.setValue("enrollGrade", false) })}
            />
            <TextField
              id="class-room"
              label="Room"
              placeholder="Optional"
              error={form.formState.errors.room?.message}
              {...form.register("room")}
            />
          </div>

          <TextField
            id="class-term"
            label="Term"
            error={form.formState.errors.term?.message}
            {...form.register("term")}
          />

          <div className="space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="text-base font-medium text-foreground">Weekly schedule</span>
              <ActionButton
                type="button"
                intent="neutral"
                onClick={() =>
                  scheduleFields.append({ dayOfWeek: 3, startTime: "15:30", endTime: "17:00" })
                }
              >
                Add day
              </ActionButton>
            </div>
            {scheduleFields.fields.map((field, index) => (
              <div key={field.id} className="rounded-2xl border border-border p-3 space-y-2">
                <Select
                  value={String(fields.schedule?.[index]?.dayOfWeek)}
                  onValueChange={(v) =>
                    form.setValue(`schedule.${index}.dayOfWeek`, Number(v))
                  }
                >
                  <SelectTrigger className="h-11 w-full rounded-xl bg-background px-3 text-base">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS_OF_WEEK.map((day, idx) => (
                      <SelectItem key={day} value={String(idx)}>
                        {day}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    className="h-11 rounded-xl border border-input bg-card px-3 text-base"
                    {...form.register(`schedule.${index}.startTime`)}
                  />
                  <input
                    type="time"
                    className="h-11 rounded-xl border border-input bg-card px-3 text-base"
                    {...form.register(`schedule.${index}.endTime`)}
                  />
                </div>
                {scheduleFields.fields.length > 1 && (
                  <ActionButton
                    type="button"
                    intent="destructive"
                    onClick={() => scheduleFields.remove(index)}
                  >
                    Remove
                  </ActionButton>
                )}
              </div>
            ))}
          </div>
          {!editing && <div className="border-t pt-3">
            <label className="flex min-h-11 items-center gap-3 font-semibold">
              <Checkbox checked={!!fields.enrollGrade} onCheckedChange={v => form.setValue("enrollGrade", v === true)} />
              Enroll all students in Grade {String(fields.grade || "…")}
            </label>
            <p className="text-sm text-muted-foreground">{fields.enrollGrade
              ? "Adds all current students in this grade at this center."
              : "You can enroll students one by one later."}</p>
          </div>}
        </form>
      </FormSheet>

      <ConfirmAction
        open={Boolean(deleting)}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Archive ${deleting?.title}?`}
        description="This hides the class from active lists while keeping historical attendance and published marks safe."
        confirmLabel="Delete"
        loading={isDeleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
