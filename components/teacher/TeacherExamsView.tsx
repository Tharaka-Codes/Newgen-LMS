"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiFieldError, applyApiFieldErrors } from "@/lib/api-error";
import { useTeacherClock } from "./useTeacherClock";
import { checkAssessmentEvaluationWindow } from "@/modules/marks/evaluation-window";
import { z } from "zod";
import { FormLabel, FormError, inputErrorClass } from "@/components/ui/form-field";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  TeacherHeading,
  TeacherSearch,
  TeacherStatus,
  teacherAction,
  teacherActionDelete,
  teacherActionNeutral,
  teacherCard,
  teacherCardFooter,
  teacherDate,
  teacherField,
  teacherSuccess,
} from "./TeacherUI";

interface AssessmentRecord {
  id: string;
  slug?: string;
  title: string;
  type: "exam" | "test" | "mcq_quiz" | "paper" | "assignment";
  subject: string;
  subjectId: string;
  classes: string[];
  classIds: string[];
  evaluators: string[];
  evaluatorIds: string[];
  totalMarks: number;
  passMark: number;
  weight: number;
  dateMode: "single" | "multiple";
  sessions: Array<{ date: string; startTime: string; endTime: string }>;
  status: "draft" | "scheduled" | "ongoing" | "waiting_marks" | "completed";
  createdAt: string;
}

const createExamSchema = z.object({
  title: z.string().min(2, "Assessment title must be at least 2 characters").trim(),
  type: z.enum(["exam", "test", "mcq_quiz", "paper", "assignment"]),
  subjectId: z.string().min(1, "Please select a subject"),
  selectedClassId: z.string().min(1, "Please select a target class"),
  date: z
    .string()
    .min(1, "Assessment date is required")
    .refine((d) => {
      const today = new Date().toISOString().slice(0, 10);
      return d >= today;
    }, "Assessment date cannot be in the past"),
  startTime: z.string().min(1, "Start time is required"),
  endTime: z.string().min(1, "End time is required"),
  totalMarks: z.coerce.number().min(1, "Total marks must be at least 1"),
  passMark: z.coerce.number().min(0, "Pass mark must be 0 or higher"),
  weight: z.coerce.number().min(0.1, "Weight must be at least 0.1"),
});
type CreateExamFormData = z.infer<typeof createExamSchema>;

export function TeacherExamsView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const params = useSearchParams();

  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<string>("all");
  const show = params.get("show") || "all";
  const [createOpen, setCreateOpen] = React.useState(false);

  // Delete assessment state
  const [deleteExamId, setDeleteExamId] = React.useState<string | null>(null);
  const [deleteExamTitle, setDeleteExamTitle] = React.useState("");

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/exams/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Couldn’t delete the test.");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exams"] });
      queryClient.invalidateQueries({ queryKey: ["staff-assignment-options"] });
      setDeleteExamId(null);
      setDeleteExamTitle("");
      toast.success("Test deleted.");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Couldn’t delete the test.");
    },
  });

  const { now, today: todayDate, timeZone } = useTeacherClock();

  // React Hook Form for Save test
  const examForm = useForm<CreateExamFormData>({
    resolver: zodResolver(createExamSchema) as unknown as Resolver<CreateExamFormData>,
    defaultValues: {
      title: "",
      type: "exam",
      subjectId: "",
      selectedClassId: "",
      date: "",
      startTime: "09:00",
      endTime: "11:00",
      totalMarks: 100,
      passMark: 40,
      weight: 1.0,
    },
  });

  // Fetch assessments
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["exams", "teacher", user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/exams");
      if (!res.ok) throw new Error("Failed to load assessments");
      return res.json();
    },
  });

  const assessments: AssessmentRecord[] = data?.data || [];

  // Dropdown options
  const { data: subjectsData } = useQuery({
    queryKey: ["subjects-list"],
    queryFn: async () => (await fetch("/api/v1/subjects")).json(),
  });
  const { data: classesData } = useQuery({
    queryKey: ["classes-list"],
    queryFn: async () => (await fetch("/api/v1/classes")).json(),
  });

  // Create mutation
  const createMutation = useMutation({
    mutationFn: async (formData: CreateExamFormData) => {
      const res = await fetch("/api/v1/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formData.title,
          type: formData.type,
          subjectId: formData.subjectId,
          classIds: [formData.selectedClassId],
          totalMarks: formData.totalMarks,
          passMark: formData.passMark,
          weight: formData.weight,
          dateMode: "single",
          sessions: [{ date: formData.date, startTime: formData.startTime, endTime: formData.endTime }],
          evaluatorIds: [],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Couldn’t save the test.", json.error?.fields);
      }
      return json.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["exams"] });
      queryClient.invalidateQueries({ queryKey: ["staff-assignment-options"] });
      setCreateOpen(false);
      examForm.reset();
      toast.success("Test scheduled.");
      if (data?.slug || data?.id) {
        router.push(`/exams/${data.slug || data.id}?tab=staff`);
      }
    },
    onError: (err: ApiFieldError) => {
      applyApiFieldErrors(err, examForm.setError);
      toast.error(err.message || "Couldn’t save the test.");
    },
  });

  const entries = assessments.map((test) => ({
    test,
    needsMarks: !!now && test.status !== "draft" && test.status !== "completed" &&
      checkAssessmentEvaluationWindow({ ...test, now, timeZone }).hasEnded,
  }));
  const filtered = entries.filter(({ test: a, needsMarks }) => {
    const matchesSearch =
      !search ||
      a.title.toLowerCase().includes(search.toLowerCase()) ||
      (a.subject && a.subject.toLowerCase().includes(search.toLowerCase()));
    const matchesType = typeFilter === "all" || a.type === typeFilter;
    const matchesStatus = show === "marks" ? needsMarks
      : show === "upcoming" ? !needsMarks && ["scheduled", "ongoing"].includes(a.status)
      : show === "past" ? needsMarks || a.status === "completed" : true;
    return matchesSearch && matchesType && matchesStatus;
  });

  function changeStatus(value: string) {
    const url = new URL(window.location.href);
    if (value === "all") url.searchParams.delete("show");
    else url.searchParams.set("show", value);
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="space-y-5">
      <TeacherHeading title="Tests" action={hasPermission("exams.create") && (
        <button type="button" className={teacherSuccess} onClick={() => setCreateOpen(true)}><Plus aria-hidden="true" className="size-4" /> Add test</button>
      )} />
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <TeacherSearch label="Find a test" value={search} onChange={setSearch} />
        <select aria-label="Test status" value={show} onChange={(event) => changeStatus(event.target.value)} className={teacherField}>
          <option value="all">All statuses</option>
          <option value="upcoming">Upcoming</option>
          <option value="marks">Waiting for marks</option>
          <option value="past">Past tests</option>
        </select>
        <select aria-label="Test type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className={teacherField}>
          <option value="all">All types</option>
          <option value="exam">Exam</option>
          <option value="test">Test</option>
          <option value="mcq_quiz">Quiz</option>
          <option value="paper">Paper</option>
          <option value="assignment">Assignment</option>
        </select>
      </div>
      {isLoading ? <TeacherStatus>Loading tests…</TeacherStatus> : isError ? (
        <TeacherStatus retry={() => void refetch()}>Couldn’t load tests.</TeacherStatus>
      ) : !filtered.length ? <TeacherStatus>{assessments.length ? "No tests match." : "No tests yet."}</TeacherStatus> : (
        <ul className="grid gap-4 md:grid-cols-2">
          {filtered.map(({ test: item, needsMarks }) => {
            const href = `/exams/${item.slug || item.id}`;
            const slot = item.sessions?.[0];
            const status = needsMarks ? "Waiting for marks" : item.status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
            const detail = [item.subject, ...item.classes, teacherDate(slot?.date)].filter(Boolean).join(" · ");
            return (
              <li key={item.id} className={teacherCard}>
                <div>
                  <h2 className="text-base font-bold break-words">
                    <Link href={href} className="hover:text-primary hover:underline">{item.title}</Link>
                  </h2>
                  {detail && <p className="mt-1 text-sm break-words text-muted-foreground">{detail}</p>}
                  <p className="mt-1.5 text-xs font-semibold text-primary">{status}</p>
                </div>
                <div className={teacherCardFooter}>
                  <Link href={href} className={teacherActionNeutral}>View</Link>
                  <Link href={`${href}?tab=results`} className={teacherActionNeutral}>Results</Link>
                  {hasPermission("marks.evaluate") && needsMarks && (
                    <Link href={`/evaluate-marks?assessmentId=${item.id}`} className={teacherAction}>Enter marks</Link>
                  )}
                  {hasPermission("exams.delete") && (
                    <button type="button" className={teacherActionDelete} onClick={() => { setDeleteExamId(item.id); setDeleteExamTitle(item.title); }}>Delete</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Save test Modal */}
      <Dialog open={createOpen} onOpenChange={(open) => { setCreateOpen(open); if (!open) examForm.reset(); }}>
        <DialogContent className="max-w-lg rounded-3xl p-6 sm:p-8 bg-card border-border shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-extrabold text-foreground">
              Add test
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Choose the class, date and marks.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={examForm.handleSubmit((data) => createMutation.mutate(data))} className="space-y-4 pt-2">
            <div>
              <FormLabel label="Title" required />
              <Input
                placeholder="e.g. Mid-Term Mathematics Exam"
                {...examForm.register("title")}
                className={inputErrorClass(examForm.formState.errors.title)}
              />
              <FormError message={examForm.formState.errors.title?.message} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <FormLabel label="Type" required />
                <Select
                  {...examForm.register("type")}
                  className={inputErrorClass(examForm.formState.errors.type)}
                >
                  <option value="exam">Term Exam</option>
                  <option value="test">Class Test</option>
                  <option value="mcq_quiz">MCQ Quiz</option>
                  <option value="assignment">Assignment</option>
                  <option value="paper">Paper</option>
                </Select>
                <FormError message={examForm.formState.errors.type?.message} />
              </div>

              <div>
                <FormLabel label="Subject" required />
                <Select
                  {...examForm.register("subjectId")}
                  className={inputErrorClass(examForm.formState.errors.subjectId)}
                >
                  <option value="">Select Subject...</option>
                  {(subjectsData?.data || []).map((sub: { id: string; name: string }) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </Select>
                <FormError message={examForm.formState.errors.subjectId?.message} />
              </div>
            </div>

            <div>
              <FormLabel label="Class" required />
              <Select
                {...examForm.register("selectedClassId")}
                className={inputErrorClass(examForm.formState.errors.selectedClassId)}
              >
                <option value="">Select Class Batch...</option>
                {(classesData?.data || []).map((cls: { id: string; name: string; subject?: string }) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} ({cls.subject})
                  </option>
                ))}
              </Select>
              <FormError message={examForm.formState.errors.selectedClassId?.message} />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <FormLabel label="Date" required />
                <Input
                  type="date"
                  min={todayDate || undefined}
                  onClick={(e) => {
                    try {
                      (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
                    } catch {}
                  }}
                  {...examForm.register("date")}
                  className={cn("cursor-pointer", inputErrorClass(examForm.formState.errors.date))}
                />
                <FormError message={examForm.formState.errors.date?.message} />
              </div>
              <div>
                <FormLabel label="Start Time" required />
                <Input
                  type="time"
                  {...examForm.register("startTime")}
                  className={inputErrorClass(examForm.formState.errors.startTime)}
                />
                <FormError message={examForm.formState.errors.startTime?.message} />
              </div>
              <div>
                <FormLabel label="End Time" required />
                <Input
                  type="time"
                  {...examForm.register("endTime")}
                  className={inputErrorClass(examForm.formState.errors.endTime)}
                />
                <FormError message={examForm.formState.errors.endTime?.message} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <FormLabel label="Total Marks" required />
                <Input
                  type="number"
                  min={1}
                  placeholder="e.g. 100"
                  {...examForm.register("totalMarks")}
                  className={inputErrorClass(examForm.formState.errors.totalMarks)}
                />
                <FormError message={examForm.formState.errors.totalMarks?.message} />
              </div>
              <div>
                <FormLabel label="Pass Mark" required />
                <Input
                  type="number"
                  min={0}
                  placeholder="e.g. 40"
                  {...examForm.register("passMark")}
                  className={inputErrorClass(examForm.formState.errors.passMark)}
                />
                <FormError message={examForm.formState.errors.passMark?.message} />
              </div>
              <div>
                <FormLabel label="Weight (x)" optional />
                <Input
                  type="number"
                  step="0.1"
                  min={0.1}
                  placeholder="e.g. 1.0"
                  {...examForm.register("weight")}
                  className={inputErrorClass(examForm.formState.errors.weight)}
                />
                <FormError message={examForm.formState.errors.weight?.message} />
              </div>
            </div>

            <DialogFooter className="pt-4 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                className="rounded-full h-11 px-5"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="success"
                disabled={createMutation.isPending}
                className="rounded-full h-11 px-6 font-semibold"
              >
                {createMutation.isPending ? "Adding…" : "Add test"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete test Dialog */}
      <Dialog
        open={!!deleteExamId}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteExamId(null);
            setDeleteExamTitle("");
          }
        }}
      >
        <DialogContent className="max-w-md rounded-3xl p-6 sm:p-7 bg-card border-border shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold text-foreground">
              Delete test
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-1">
              Are you sure you want to delete <span className="font-bold text-foreground">&quot;{deleteExamTitle}&quot;</span>? All scheduled sessions and associated records will be permanently removed. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-4 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteExamId(null);
                setDeleteExamTitle("");
              }}
              className="rounded-full h-10 px-5"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (deleteExamId) deleteMutation.mutate(deleteExamId);
              }}
              className="rounded-full h-10 px-6 font-bold"
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
