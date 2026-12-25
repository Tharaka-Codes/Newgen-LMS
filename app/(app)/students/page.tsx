"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { studentInputSchema } from "@/core/schemas";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { FormSheet } from "@/components/shared/FormSheet";
import { TextField } from "@/components/shared/TextField";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StateBlocks";

type StudentFormValues = z.input<typeof studentInputSchema>;

interface StudentRow {
  id: string;
  displayName: string;
  login: string;
  admissionNumber: string;
  grade: number;
  status: string;
}

export default function StudentsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [setupInfo, setSetupInfo] = React.useState<{
    login: string;
    setupCode: string;
  } | null>(null);

  const query = useQuery({
    queryKey: ["students", search],
    queryFn: async () => {
      const res = await fetch(`/api/v1/students?q=${encodeURIComponent(search)}`);
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data.students as StudentRow[];
    },
  });

  const form = useForm<StudentFormValues>({
    resolver: zodResolver(studentInputSchema),
    defaultValues: {
      displayName: "",
      admissionNumber: "",
      grade: 10,
      login: "",
      guardianName: "",
      guardianPhone: "",
    },
  });

  async function onSubmit(values: StudentFormValues) {
    const res = await fetch("/api/v1/students", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || "Could not add student.");
      return;
    }
    setSetupInfo({ login: json.data.login, setupCode: json.data.setupCode });
    toast.success("Student added");
    form.reset();
    await qc.invalidateQueries({ queryKey: ["students"] });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students"
        action={
          <ActionButton
            intent="primary"
            onClick={() => {
              setSetupInfo(null);
              setOpen(true);
            }}
          >
            Add student
          </ActionButton>
        }
      />

      <div className="max-w-md">
        <TextField
          id="search-students"
          label="Search students"
          placeholder="Name or admission number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}

      {query.data && query.data.length === 0 && (
        <EmptyState
          title="No students yet"
          description="Add a student to enroll them into your classes."
          action={
            <ActionButton intent="primary" onClick={() => setOpen(true)}>
              Add student
            </ActionButton>
          }
        />
      )}

      {query.data && query.data.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {query.data.map((s) => (
            <DataCard
              key={s.id}
              title={s.displayName}
              meta={`#${s.admissionNumber} • Grade ${s.grade}`}
              status={
                <StatusText tone={s.status === "active" ? "success" : "neutral"}>
                  {s.status}
                </StatusText>
              }
              actions={
                <ActionButton intent="neutral" asChild>
                  <Link href={`/analysis?studentId=${s.id}`}>Report</Link>
                </ActionButton>
              }
            />
          ))}
        </div>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={setupInfo ? "Student setup code" : "Add student"}
        footer={
          setupInfo ? (
            <ActionButton intent="primary" onClick={() => setOpen(false)}>
              Done
            </ActionButton>
          ) : (
            <>
              <ActionButton intent="neutral" onClick={() => setOpen(false)}>
                Cancel
              </ActionButton>
              <ActionButton
                intent="primary"
                loading={form.formState.isSubmitting}
                onClick={form.handleSubmit(onSubmit)}
              >
                Add student
              </ActionButton>
            </>
          )
        }
      >
        {setupInfo ? (
          <div className="space-y-4 rounded-2xl border border-primary/30 bg-primary-soft p-5">
            <p className="text-base text-foreground">
              Share this login and one-time setup code with the student.
            </p>
            <div>
              <p className="text-sm text-muted-foreground">Login ID</p>
              <p className="text-lg font-bold">{setupInfo.login}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Setup code</p>
              <p className="font-mono text-2xl font-bold text-primary">{setupInfo.setupCode}</p>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <TextField
              id="student-name"
              label="Full name"
              required
              error={form.formState.errors.displayName?.message}
              {...form.register("displayName")}
            />
            <TextField
              id="student-adm"
              label="Admission number"
              required
              error={form.formState.errors.admissionNumber?.message}
              {...form.register("admissionNumber")}
            />
            <TextField
              id="student-grade"
              type="number"
              label="Grade"
              min={1}
              max={13}
              required
              error={form.formState.errors.grade?.message as string | undefined}
              {...form.register("grade")}
            />
            <TextField
              id="student-login"
              label="Login ID (optional)"
              hint="Leave blank to generate from admission number"
              error={form.formState.errors.login?.message}
              {...form.register("login")}
            />
            <TextField
              id="student-guardian"
              label="Guardian name"
              error={form.formState.errors.guardianName?.message}
              {...form.register("guardianName")}
            />
            <TextField
              id="student-phone"
              label="Guardian phone"
              error={form.formState.errors.guardianPhone?.message}
              {...form.register("guardianPhone")}
            />
          </form>
        )}
      </FormSheet>
    </div>
  );
}
