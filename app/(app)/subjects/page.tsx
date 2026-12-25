"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { subjectInputSchema } from "@/core/schemas";
import { formatGradeRanges } from "@/lib/format";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader } from "@/components/shared/DataCard";
import { ConfirmAction, FormSheet } from "@/components/shared/FormSheet";
import { FieldWrapper, TextField } from "@/components/shared/TextField";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StateBlocks";

interface SubjectRow {
  id: string;
  name: string;
  code: string;
  grades: number[];
  description: string;
  canEdit: boolean;
}

const ALL_GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export default function SubjectsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SubjectRow | null>(null);
  const [deleting, setDeleting] = React.useState<SubjectRow | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const query = useQuery({
    queryKey: ["subjects", search],
    queryFn: async () => {
      const res = await fetch(`/api/v1/subjects?q=${encodeURIComponent(search)}`);
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data.subjects as SubjectRow[];
    },
  });

  const form = useForm<z.input<typeof subjectInputSchema>>({
    resolver: zodResolver(subjectInputSchema),
    defaultValues: { name: "", code: "", grades: [10, 11], description: "" },
  });

  const selectedGrades = (form.watch("grades") as number[]) || [];

  function openCreate() {
    setEditing(null);
    form.reset({ name: "", code: "", grades: [10, 11], description: "" });
    setOpen(true);
  }

  function openEdit(s: SubjectRow) {
    setEditing(s);
    form.reset({
      name: s.name,
      code: s.code,
      grades: s.grades,
      description: s.description,
    });
    setOpen(true);
  }

  function toggleGrade(g: number) {
    const next = selectedGrades.includes(g)
      ? selectedGrades.filter((x) => x !== g)
      : [...selectedGrades, g].sort((a, b) => a - b);
    form.setValue("grades", next, { shouldValidate: true });
  }

  async function onSubmit(values: z.input<typeof subjectInputSchema>) {
    const url = editing ? `/api/v1/subjects/${editing.id}` : "/api/v1/subjects";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || "Could not save subject.");
      return;
    }
    toast.success(editing ? "Subject updated" : "Subject added");
    setOpen(false);
    await qc.invalidateQueries({ queryKey: ["subjects"] });
  }

  async function handleDelete() {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/v1/subjects/${deleting.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not delete subject.");
        return;
      }
      toast.success("Subject deleted");
      setDeleting(null);
      await qc.invalidateQueries({ queryKey: ["subjects"] });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subjects"
        action={
          <ActionButton intent="primary" onClick={openCreate}>
            Add subject
          </ActionButton>
        }
      />

      <div className="max-w-md">
        <TextField
          id="search-subjects"
          label="Search subjects"
          placeholder="Name or code"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}

      {query.data && query.data.length === 0 && (
        <EmptyState
          title={search ? "No matching subjects" : "No subjects yet"}
          description={
            search
              ? "Try a different search or clear your filter."
              : "Add your first subject to start creating classes."
          }
          imageSrc="/images/lms/empty-books.png"
          action={
            search ? (
              <ActionButton intent="neutral" onClick={() => setSearch("")}>
                Clear filters
              </ActionButton>
            ) : (
              <ActionButton intent="primary" onClick={openCreate}>
                Add subject
              </ActionButton>
            )
          }
        />
      )}

      {query.data && query.data.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {query.data.map((s) => (
            <DataCard
              key={s.id}
              title={s.name}
              meta={`${s.code} • ${formatGradeRanges(s.grades)}`}
              actions={
                s.canEdit ? (
                  <>
                    <ActionButton intent="edit" onClick={() => openEdit(s)}>
                      Edit
                    </ActionButton>
                    <ActionButton intent="destructive" onClick={() => setDeleting(s)}>
                      Delete
                    </ActionButton>
                  </>
                ) : undefined
              }
            />
          ))}
        </div>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Edit subject" : "Add subject"}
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
              {editing ? "Save changes" : "Add subject"}
            </ActionButton>
          </>
        }
      >
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <TextField
            id="subject-name"
            label="Subject name"
            placeholder="e.g. Mathematics"
            required
            error={form.formState.errors.name?.message}
            {...form.register("name")}
          />
          <TextField
            id="subject-code"
            label="Subject code"
            placeholder="e.g. MATH"
            required
            error={form.formState.errors.code?.message}
            {...form.register("code")}
          />
          <FieldWrapper
            id="subject-grades"
            label="Grades"
            required
            error={form.formState.errors.grades?.message as string | undefined}
          >
            <div className="flex flex-wrap gap-2">
              {ALL_GRADES.map((g) => {
                const active = selectedGrades.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => toggleGrade(g)}
                    className={`size-11 rounded-full border text-base font-semibold transition-colors ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:bg-secondary"
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </FieldWrapper>
          <TextField
            id="subject-desc"
            label="Description"
            placeholder="Optional note"
            error={form.formState.errors.description?.message}
            {...form.register("description")}
          />
        </form>
      </FormSheet>

      <ConfirmAction
        open={Boolean(deleting)}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="This archives the subject. Subjects with active classes cannot be deleted."
        confirmLabel="Delete"
        loading={isDeleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
