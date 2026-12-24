"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiFieldError, applyApiFieldErrors } from "@/lib/api-error";
import { z } from "zod";
import { FormLabel, FormError, inputErrorClass } from "@/components/ui/form-field";
import {
  Users,
  Plus,
  UserPlus,
} from "lucide-react";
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
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TeacherHeading,
  TeacherLink,
  TeacherSearch,
  TeacherStatus,
   teacherAction,
  teacherActionAdd,
  teacherActionDelete,
  teacherActionNeutral,
  teacherCard,
  teacherCardFooter,
  teacherField,
  teacherSuccess,
  teacherTime,
} from "./TeacherUI";

interface ClassRecord {
  id: string;
  name: string;
  slug?: string;
  subject?: string;
  subjectId?: string;
  grade?: number;
  teacher?: string;
  schedule: {
    type: "regular" | "special";
    regular?: {
      daysOfWeek: number[];
      startTime: string;
      endTime: string;
    };
    special?: {
      sessions: Array<{ date: string; startTime: string; endTime: string }>;
    };
  };
  capacity: number;
  enrolledCount: number;
  status: "active" | "paused" | "ended";
  createdAt: string;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const addClassSchema = z
  .object({
    name: z.string().min(2, "Class name must be at least 2 characters").trim(),
    subjectId: z.string().min(1, "Please select a subject"),
    grade: z.coerce.number().min(6, "Please select a grade between 6 and 12").max(12, "Please select a grade between 6 and 12"),
    scheduleType: z.enum(["regular", "special"]),
    daysOfWeek: z.array(z.number()).optional(),
    startTime: z.string().min(1, "Start time is required"),
    endTime: z.string().min(1, "End time is required"),
    specialDate: z.string().optional(),
    capacity: z.coerce.number().min(1, "Capacity must be at least 1 student"),
  })
  .refine(
    (data) => {
      if (data.scheduleType === "special") return !!data.specialDate;
      return true;
    },
    { message: "Special session date is required", path: ["specialDate"] }
  )
  .refine(
    (data) => {
      if (data.scheduleType === "regular") return Array.isArray(data.daysOfWeek) && data.daysOfWeek.length > 0;
      return true;
    },
    { message: "Please select at least one weekly day", path: ["daysOfWeek"] }
  );
type AddClassFormData = z.infer<typeof addClassSchema>;

const editClassSchema = z
  .object({
    name: z.string().min(2, "Class name must be at least 2 characters").trim(),
    subjectId: z.string().min(1, "Please select a subject"),
    grade: z.coerce.number().min(6, "Please select a grade between 6 and 12").max(12, "Please select a grade between 6 and 12"),
    status: z.enum(["active", "paused", "ended"]),
    scheduleType: z.enum(["regular", "special"]),
    daysOfWeek: z.array(z.number()).optional(),
    startTime: z.string().min(1, "Start time is required"),
    endTime: z.string().min(1, "End time is required"),
    specialDate: z.string().optional(),
    capacity: z.coerce.number().min(1, "Capacity must be at least 1 student"),
  })
  .refine(
    (data) => {
      if (data.scheduleType === "special") return !!data.specialDate;
      return true;
    },
    { message: "Special session date is required", path: ["specialDate"] }
  )
  .refine(
    (data) => {
      if (data.scheduleType === "regular") return Array.isArray(data.daysOfWeek) && data.daysOfWeek.length > 0;
      return true;
    },
    { message: "Please select at least one weekly day", path: ["daysOfWeek"] }
  );
type EditClassFormData = z.infer<typeof editClassSchema>;

export function TeacherClassesView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, hasPermission, hasAnyPermission } = useAuth();

  const [search, setSearch] = React.useState("");
  const [tabFilter, setTabFilter] = React.useState<"all" | "regular" | "special">("all");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [enrollClassId, setEnrollClassId] = React.useState<string | null>(null);

  // Edit class state
  const [editClass, setEditClass] = React.useState<ClassRecord | null>(null);

  // Delete class state
  const [deleteClassId, setDeleteClassId] = React.useState<string | null>(null);
  const [deleteClassName, setDeleteClassName] = React.useState("");

  const [selectedStudentToAdd, setSelectedStudentToAdd] = React.useState("");

  // React Hook Form for Add Class
  const addForm = useForm<AddClassFormData>({
    mode: "all",
    resolver: zodResolver(addClassSchema) as unknown as Resolver<AddClassFormData>,
    defaultValues: {
      name: "",
      subjectId: "",
      grade: 11,
      scheduleType: "regular",
      daysOfWeek: [1, 3],
      startTime: "14:00",
      endTime: "16:00",
      specialDate: "",
      capacity: 50,
    },
  });

  // React Hook Form for Edit class
  const editForm = useForm<EditClassFormData>({
    mode: "all",
    resolver: zodResolver(editClassSchema) as unknown as Resolver<EditClassFormData>,
    defaultValues: {
      name: "",
      subjectId: "",
      grade: 11,
      status: "active",
      scheduleType: "regular",
      daysOfWeek: [1],
      startTime: "14:00",
      endTime: "16:00",
      specialDate: "",
      capacity: 50,
    },
  });

  // Fetch teacher's classes
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["classes", "teacher", user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      if (!res.ok) throw new Error("Failed to load classes");
      return res.json();
    },
  });

  const classes: ClassRecord[] = data?.data || [];

  // Dropdowns
  const { data: subjectsData } = useQuery({
    queryKey: ["subjects-list"],
    queryFn: async () => (await fetch("/api/v1/subjects")).json(),
  });
  const { data: allStudentsData, isLoading: allStudentsLoading } = useQuery({
    queryKey: ["students-for-enrollment"],
    queryFn: async () => (await fetch("/api/v1/students?limit=200")).json(),
  });

  // Enrolled students for selected class modal
  const { data: classDetailsData } = useQuery({
    queryKey: ["class-details", enrollClassId],
    queryFn: async () => {
      if (!enrollClassId) return null;
      const res = await fetch(`/api/v1/classes/${enrollClassId}`);
      if (!res.ok) throw new Error("Failed to load class details");
      return res.json();
    },
    enabled: !!enrollClassId,
  });

  const enrolledStudents = classDetailsData?.data?.students || [];

  // Create mutation
  const createMutation = useMutation({
    mutationFn: async (data: AddClassFormData) => {
      const res = await fetch("/api/v1/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          subjectId: data.subjectId,
          grade: data.grade,
          teacherId: user?.id,
          staffIds: [],
          scheduleType: data.scheduleType,
          daysOfWeek: data.scheduleType === "regular" ? data.daysOfWeek : undefined,
          startTime: data.startTime,
          endTime: data.endTime,
          sessions:
            data.scheduleType === "special" && data.specialDate
              ? [{ date: data.specialDate, startTime: data.startTime, endTime: data.endTime }]
              : undefined,
          capacity: data.capacity,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to create class", json.error?.fields);
      }
      return json.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      queryClient.invalidateQueries({ queryKey: ["staff-assignment-options"] });
      setCreateOpen(false);
      addForm.reset();
      toast.success("Class created successfully!");
      if (data?.slug || data?.id) {
        router.push(`/classes/${data.slug || data.id}?tab=students`);
      }
    },
    onError: (err: ApiFieldError) => {
      if (err.fields) {
        applyApiFieldErrors(err, addForm.setError);
      } else if (err.message) {
        const msg = err.message.toLowerCase();
        if (msg.includes("name") || msg.includes("batch")) addForm.setError("name", { message: err.message });
        else if (msg.includes("subject")) addForm.setError("subjectId", { message: err.message });
      }
      toast.error(err.message || "Failed to create class");
    },
  });

  // Edit mutation
  const updateMutation = useMutation({
    mutationFn: async (data: EditClassFormData) => {
      if (!editClass) return;
      const res = await fetch(`/api/v1/classes/${editClass.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          subjectId: data.subjectId,
          grade: data.grade,
          scheduleType: data.scheduleType,
          daysOfWeek: data.scheduleType === "regular" ? data.daysOfWeek : undefined,
          startTime: data.startTime,
          endTime: data.endTime,
          sessions:
            data.scheduleType === "special" && data.specialDate
              ? [{ date: data.specialDate, startTime: data.startTime, endTime: data.endTime }]
              : undefined,
          capacity: data.capacity,
          status: data.status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to update class", json.error?.fields);
      }
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      queryClient.invalidateQueries({ queryKey: ["staff-assignment-options"] });
      setEditClass(null);
      toast.success("Class updated successfully!");
    },
    onError: (err: ApiFieldError) => {
      if (err.fields) {
        applyApiFieldErrors(err, editForm.setError);
      } else if (err.message) {
        const msg = err.message.toLowerCase();
        if (msg.includes("name") || msg.includes("batch")) editForm.setError("name", { message: err.message });
        else if (msg.includes("subject")) editForm.setError("subjectId", { message: err.message });
      }
      toast.error(err.message || "Failed to update class");
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/classes/${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to delete class");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      queryClient.invalidateQueries({ queryKey: ["staff-assignment-options"] });
      setDeleteClassId(null);
      toast.success("Class deleted successfully!");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // Enroll student mutation
  const enrollMutation = useMutation({
    mutationFn: async (studentId: string) => {
      const res = await fetch(`/api/v1/classes/${enrollClassId}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentIds: [studentId] }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to enroll student");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["class-details", enrollClassId] });
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      queryClient.invalidateQueries({ queryKey: ["staff-assignment-options"] });
      setSelectedStudentToAdd("");
      toast.success("Student enrolled successfully");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // Open edit modal
  const handleOpenEdit = (cls: ClassRecord) => {
    setEditClass(cls);
    editForm.reset({
      name: cls.name,
      subjectId: cls.subjectId || "",
      grade: cls.grade || 11,
      scheduleType: cls.schedule?.type || "regular",
      daysOfWeek: cls.schedule?.regular?.daysOfWeek || [1],
      startTime: cls.schedule?.regular?.startTime || "14:00",
      endTime: cls.schedule?.regular?.endTime || "16:00",
      specialDate: cls.schedule?.special?.sessions?.[0]?.date || "",
      capacity: cls.capacity || 50,
      status: cls.status || "active",
    });
  };

  // Open delete confirm
  const handleOpenDelete = (cls: ClassRecord) => {
    setDeleteClassId(cls.id);
    setDeleteClassName(cls.name);
  };

  // Filtered classes
  const filteredClasses = classes.filter((c) => {
    const matchesSearch =
      !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.subject && c.subject.toLowerCase().includes(search.toLowerCase()));
    const matchesTab =
      tabFilter === "all" ||
      (tabFilter === "regular" && c.schedule?.type === "regular") ||
      (tabFilter === "special" && c.schedule?.type === "special");
    return matchesSearch && matchesTab;
  });

  const addSubjectId = useWatch({ control: addForm.control, name: "subjectId" });
  const addScheduleType = useWatch({ control: addForm.control, name: "scheduleType" });
  const addDaysOfWeek = useWatch({ control: addForm.control, name: "daysOfWeek" });
  const editSubjectId = useWatch({ control: editForm.control, name: "subjectId" });
  const editScheduleType = useWatch({ control: editForm.control, name: "scheduleType" });
  const editDaysOfWeek = useWatch({ control: editForm.control, name: "daysOfWeek" });

  return (
    <div className="space-y-5">
      <TeacherHeading title="Classes" action={hasPermission("classes.create") && (
        <button type="button" className={teacherSuccess} onClick={() => setCreateOpen(true)}><Plus aria-hidden="true" className="size-4" /> Add class</button>
      )} />
      {hasAnyPermission(["attendance.view", "attendance.mark", "attendance.create"]) && <TeacherLink href="/attendance">Attendance</TeacherLink>}
      <div className="flex flex-wrap items-center gap-3">
        <TeacherSearch label="Find a class" value={search} onChange={setSearch} />
        <select aria-label="Class type" value={tabFilter} onChange={(event) => setTabFilter(event.target.value as typeof tabFilter)} className={`${teacherField} sm:w-auto`}>
          <option value="all">All classes</option>
          <option value="regular">Weekly classes</option>
          <option value="special">Special classes</option>
        </select>
      </div>
      {isLoading ? <TeacherStatus>Loading classes…</TeacherStatus> : isError ? (
        <TeacherStatus retry={() => void refetch()}>Couldn’t load classes.</TeacherStatus>
      ) : !filteredClasses.length ? <TeacherStatus>{classes.length ? "No classes match." : "No classes yet."}</TeacherStatus> : (
        <ul className="grid gap-4 md:grid-cols-2">
          {filteredClasses.map((item) => {
            const slug = item.slug || item.id;
            const regular = item.schedule?.regular;
            const weekly = item.schedule?.type === "regular" ? regular?.daysOfWeek?.map((day) => DAY_NAMES[day]).join(", ") : "";
            const special = item.schedule?.type === "special";
            const schedule = special ? "Special class" : [weekly, teacherTime(regular?.startTime)].filter(Boolean).join(" · ");
            const gradeLabel = item.grade ? `Grade ${item.grade}` : "";
            return (
              <li key={item.id} className={teacherCard}>
                <div>
                  <h2 className="text-base font-bold break-words">
                    <Link href={`/classes/${slug}`} className="hover:text-primary hover:underline">{item.name}</Link>
                  </h2>
                  <p className="mt-1 text-sm break-words text-muted-foreground">
                    {[item.subject, gradeLabel, schedule].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {item.enrolledCount ?? 0} {item.enrolledCount === 1 ? "student" : "students"}
                    {item.status !== "active" && item.status ? ` · ${item.status}` : ""}
                  </p>
                </div>
                <div className={teacherCardFooter}>
                  <Link href={`/classes/${slug}`} className={teacherActionNeutral}>View class</Link>
                  <Link href={`/classes/${slug}?tab=students`} className={teacherActionNeutral}>Students</Link>
                  {hasPermission("classes.enrollStudents") && (
                    <button className={teacherActionAdd} type="button" onClick={() => setEnrollClassId(item.id)}>Enrol</button>
                  )}
                  {hasPermission("classes.update") && (
                    <button className={teacherAction} type="button" onClick={() => handleOpenEdit(item)}>Edit</button>
                  )}
                  {hasPermission("classes.delete") && (
                    <button className={teacherActionDelete} type="button" onClick={() => handleOpenDelete(item)}>Delete</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal 1: Add class */}
      <Dialog open={createOpen} onOpenChange={(open) => { setCreateOpen(open); if (!open) addForm.reset(); }}>
        <DialogContent className="max-w-lg rounded-3xl p-6 sm:p-8 bg-card border-border shadow-2xl">
          <DialogHeader>
            <DialogTitle>Add class</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Configure batch schedule, subject, and student enrollment limit.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={addForm.handleSubmit(
              (data) => createMutation.mutate(data),
              () => toast.error("Please fill in all required fields correctly")
            )}
            className="space-y-4 pt-2"
          >
            <div>
              <FormLabel label="Curriculum Subject" required />
              <Select
                {...addForm.register("subjectId")}
                className={inputErrorClass(addForm.formState.errors.subjectId)}
                onChange={(e) => {
                  const sId = e.target.value;
                  addForm.setValue("subjectId", sId, { shouldValidate: true });
                  const sub = subjectsData?.data?.find((s: { id: string; grades?: number[] }) => s.id === sId);
                  const grades: number[] = sub?.grades && sub.grades.length > 0 ? sub.grades : [6, 7, 8, 9, 10, 11, 12];
                  if (!grades.includes(Number(addForm.getValues("grade")))) {
                    addForm.setValue("grade", grades[0], { shouldValidate: true });
                  }
                }}
              >
                <option value="">Select subject...</option>
                {subjectsData?.data?.map((s: { id: string; code: string; name: string }) => (
                  <option key={s.id} value={s.id}>
                    {s.code} - {s.name}
                  </option>
                ))}
              </Select>
              <FormError message={addForm.formState.errors.subjectId?.message} />
            </div>

            <div>
              <FormLabel label="Grade (6 - 12)" required />
              <Select
                {...addForm.register("grade")}
                className={inputErrorClass(addForm.formState.errors.grade)}
              >
                {(() => {
                  const sId = addSubjectId;
                  const sub = subjectsData?.data?.find((s: { id: string; grades?: number[] }) => s.id === sId);
                  const grades: number[] = sub?.grades && sub.grades.length > 0 ? sub.grades : [6, 7, 8, 9, 10, 11, 12];
                  return grades.map((g) => (
                    <option key={g} value={g}>
                      Grade {g < 10 ? `0${g}` : g}
                    </option>
                  ));
                })()}
              </Select>
              <FormError message={addForm.formState.errors.grade?.message} />
            </div>

            <div>
              <FormLabel label="Class Name" required />
              <Input
                placeholder="e.g. Batch 2026 - Theory & Revision"
                {...addForm.register("name")}
                className={inputErrorClass(addForm.formState.errors.name)}
              />
              <FormError message={addForm.formState.errors.name?.message} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Schedule Type" required />
                <Select
                  {...addForm.register("scheduleType")}
                  className={inputErrorClass(addForm.formState.errors.scheduleType)}
                >
                  <option value="regular">Regular (Weekly)</option>
                  <option value="special">Special (One-off)</option>
                </Select>
                <FormError message={addForm.formState.errors.scheduleType?.message} />
              </div>

              <div>
                <FormLabel label="Student Capacity" required />
                <Input
                  type="number"
                  min={1}
                  placeholder="e.g. 50"
                  {...addForm.register("capacity")}
                  className={inputErrorClass(addForm.formState.errors.capacity)}
                />
                <FormError message={addForm.formState.errors.capacity?.message} />
              </div>
            </div>

            {addScheduleType === "regular" ? (
              <div className="space-y-3 p-4 rounded-2xl bg-secondary/40 border border-border">
                <p className="text-xs font-bold text-foreground">Weekly Days</p>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_NAMES.map((d, idx) => {
                    const currentDays = addDaysOfWeek || [];
                    const active = currentDays.includes(idx);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          const updated = active
                            ? currentDays.filter((x) => x !== idx)
                            : [...currentDays, idx];
                          addForm.setValue("daysOfWeek", updated, { shouldValidate: true });
                        }}
                        className={cn(
                          "size-8 rounded-full text-xs font-bold transition-all",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-card border border-border text-muted-foreground hover:bg-secondary"
                        )}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
                <FormError message={addForm.formState.errors.daysOfWeek?.message} />

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <FormLabel label="Start Time" required />
                    <Input
                      type="time"
                      {...addForm.register("startTime")}
                      className={inputErrorClass(addForm.formState.errors.startTime)}
                    />
                    <FormError message={addForm.formState.errors.startTime?.message} />
                  </div>
                  <div>
                    <FormLabel label="End Time" required />
                    <Input
                      type="time"
                      {...addForm.register("endTime")}
                      className={inputErrorClass(addForm.formState.errors.endTime)}
                    />
                    <FormError message={addForm.formState.errors.endTime?.message} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 p-4 rounded-2xl bg-secondary/40 border border-border">
                <p className="text-xs font-bold text-foreground">Special Session Date & Time</p>
                <div>
                  <FormLabel label="Date" required />
                  <Input
                    type="date"
                    {...addForm.register("specialDate")}
                    className={inputErrorClass(addForm.formState.errors.specialDate)}
                  />
                  <FormError message={addForm.formState.errors.specialDate?.message} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FormLabel label="Start Time" required />
                    <Input
                      type="time"
                      {...addForm.register("startTime")}
                      className={inputErrorClass(addForm.formState.errors.startTime)}
                    />
                    <FormError message={addForm.formState.errors.startTime?.message} />
                  </div>
                  <div>
                    <FormLabel label="End Time" required />
                    <Input
                      type="time"
                      {...addForm.register("endTime")}
                      className={inputErrorClass(addForm.formState.errors.endTime)}
                    />
                    <FormError message={addForm.formState.errors.endTime?.message} />
                  </div>
                </div>
              </div>
            )}

            <DialogFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                className="rounded-full"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="success"
                disabled={createMutation.isPending}
                className="rounded-full"
              >
                {createMutation.isPending ? "Adding…" : "Add class"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal 2: Edit class */}
      <Dialog open={!!editClass} onOpenChange={(open) => !open && setEditClass(null)}>
        <DialogContent className="max-w-lg rounded-3xl p-6 sm:p-8 bg-card border-border shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-extrabold text-foreground">
              Edit class
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Update class details, schedule, capacity, and active status.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={editForm.handleSubmit(
              (data) => updateMutation.mutate(data),
              () => toast.error("Please fill in all required fields correctly")
            )}
            className="space-y-4 pt-2"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Curriculum Subject" required />
                <Select
                  {...editForm.register("subjectId")}
                  className={inputErrorClass(editForm.formState.errors.subjectId)}
                  onChange={(e) => {
                    const sId = e.target.value;
                    editForm.setValue("subjectId", sId, { shouldValidate: true });
                    const sub = subjectsData?.data?.find((s: { id: string; grades?: number[] }) => s.id === sId);
                    const grades: number[] = sub?.grades && sub.grades.length > 0 ? sub.grades : [6, 7, 8, 9, 10, 11, 12];
                    if (!grades.includes(Number(editForm.getValues("grade")))) {
                      editForm.setValue("grade", grades[0], { shouldValidate: true });
                    }
                  }}
                >
                  <option value="">Select subject...</option>
                  {subjectsData?.data?.map((s: { id: string; code: string; name: string }) => (
                    <option key={s.id} value={s.id}>
                      {s.code} - {s.name}
                    </option>
                  ))}
                </Select>
                <FormError message={editForm.formState.errors.subjectId?.message} />
              </div>

              <div>
                <FormLabel label="Grade (6 - 12)" required />
                <Select
                  {...editForm.register("grade")}
                  className={inputErrorClass(editForm.formState.errors.grade)}
                >
                  {(() => {
                    const sId = editSubjectId;
                    const sub = subjectsData?.data?.find((s: { id: string; grades?: number[] }) => s.id === sId);
                    const grades: number[] = sub?.grades && sub.grades.length > 0 ? sub.grades : [6, 7, 8, 9, 10, 11, 12];
                    return grades.map((g) => (
                      <option key={g} value={g}>
                        Grade {g < 10 ? `0${g}` : g}
                      </option>
                    ));
                  })()}
                </Select>
                <FormError message={editForm.formState.errors.grade?.message} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Class Name" required />
                <Input
                  placeholder="e.g. Batch 2026 - Theory & Revision"
                  {...editForm.register("name")}
                  className={inputErrorClass(editForm.formState.errors.name)}
                />
                <FormError message={editForm.formState.errors.name?.message} />
              </div>

              <div>
                <FormLabel label="Status" required />
                <Select
                  {...editForm.register("status")}
                  className={inputErrorClass(editForm.formState.errors.status)}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="ended">Ended</option>
                </Select>
                <FormError message={editForm.formState.errors.status?.message} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Schedule Type" required />
                <Select
                  {...editForm.register("scheduleType")}
                  className={inputErrorClass(editForm.formState.errors.scheduleType)}
                >
                  <option value="regular">Regular (Weekly)</option>
                  <option value="special">Special (One-off)</option>
                </Select>
                <FormError message={editForm.formState.errors.scheduleType?.message} />
              </div>

              <div>
                <FormLabel label="Student Capacity" required />
                <Input
                  type="number"
                  min={1}
                  placeholder="e.g. 50"
                  {...editForm.register("capacity")}
                  className={inputErrorClass(editForm.formState.errors.capacity)}
                />
                <FormError message={editForm.formState.errors.capacity?.message} />
              </div>
            </div>

            {editScheduleType === "regular" ? (
              <div className="space-y-3 p-4 rounded-2xl bg-secondary/40 border border-border">
                <p className="text-xs font-bold text-foreground">Weekly Days</p>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_NAMES.map((d, idx) => {
                    const currentDays = editDaysOfWeek || [];
                    const active = currentDays.includes(idx);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          const updated = active
                            ? currentDays.filter((x) => x !== idx)
                            : [...currentDays, idx];
                          editForm.setValue("daysOfWeek", updated, { shouldValidate: true });
                        }}
                        className={cn(
                          "size-8 rounded-full text-xs font-bold transition-all",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-card border border-border text-muted-foreground hover:bg-secondary"
                        )}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
                <FormError message={editForm.formState.errors.daysOfWeek?.message} />

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <FormLabel label="Start Time" required />
                    <Input
                      type="time"
                      {...editForm.register("startTime")}
                      className={inputErrorClass(editForm.formState.errors.startTime)}
                    />
                    <FormError message={editForm.formState.errors.startTime?.message} />
                  </div>
                  <div>
                    <FormLabel label="End Time" required />
                    <Input
                      type="time"
                      {...editForm.register("endTime")}
                      className={inputErrorClass(editForm.formState.errors.endTime)}
                    />
                    <FormError message={editForm.formState.errors.endTime?.message} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 p-4 rounded-2xl bg-secondary/40 border border-border">
                <p className="text-xs font-bold text-foreground">Special Session Date & Time</p>
                <div>
                  <FormLabel label="Date" required />
                  <Input
                    type="date"
                    {...editForm.register("specialDate")}
                    className={inputErrorClass(editForm.formState.errors.specialDate)}
                  />
                  <FormError message={editForm.formState.errors.specialDate?.message} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FormLabel label="Start Time" required />
                    <Input
                      type="time"
                      {...editForm.register("startTime")}
                      className={inputErrorClass(editForm.formState.errors.startTime)}
                    />
                    <FormError message={editForm.formState.errors.startTime?.message} />
                  </div>
                  <div>
                    <FormLabel label="End Time" required />
                    <Input
                      type="time"
                      {...editForm.register("endTime")}
                      className={inputErrorClass(editForm.formState.errors.endTime)}
                    />
                    <FormError message={editForm.formState.errors.endTime?.message} />
                  </div>
                </div>
              </div>
            )}

            <DialogFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditClass(null)}
                className="rounded-full"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending}
                className="rounded-full bg-primary text-primary-foreground"
              >
                {updateMutation.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal 3: Manage Students in this class */}
      <Dialog
        open={!!enrollClassId}
        onOpenChange={(open) => !open && setEnrollClassId(null)}
      >
        <DialogContent className="max-w-xl rounded-3xl p-6 sm:p-8 bg-card border-border shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-extrabold text-foreground">
              Manage Students in this class
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Add or view students assigned to this class batch.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 pt-2">
            {/* Add Student Control */}
            {allStudentsLoading ? (
              <div className="flex gap-2 items-center py-2">
                <Skeleton className="h-10 flex-1 rounded-xl" />
                <Skeleton className="h-10 w-24 rounded-full" />
              </div>
            ) : (
              <div className="flex gap-2">
                <Select
                  value={selectedStudentToAdd}
                  onChange={(e) => setSelectedStudentToAdd(e.target.value)}
                >
                  <option value="">Select a student to enroll...</option>
                  {allStudentsData?.data
                    ?.filter(
                      (st: { id: string; name: string; username: string; grade?: string }) =>
                        !enrolledStudents.some((e: { id: string }) => e.id === st.id)
                    )
                    .map((st: { id: string; name: string; username: string; grade?: string }) => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.username}) - {st.grade || "No Grade"}
                      </option>
                    ))}
                </Select>
                <Button
                  variant="success"
                  onClick={() => enrollMutation.mutate(selectedStudentToAdd)}
                  disabled={!selectedStudentToAdd || enrollMutation.isPending}
                  className="rounded-full shrink-0 gap-1.5"
                >
                  <UserPlus className="size-4" />
                  <span>Enrol</span>
                </Button>
              </div>
            )}

            {/* Current Students List */}
            <div className="space-y-2">
              <h5 className="text-xs font-bold text-foreground flex items-center justify-between">
                <span>Currently Enrolled ({enrolledStudents.length})</span>
              </h5>

              {enrolledStudents.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-border rounded-2xl">
                  <Users className="size-8 mx-auto text-muted-foreground/40" />
                  <p className="text-xs text-muted-foreground mt-1">
                    No students enrolled yet. Select a student above to add them.
                  </p>
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                  {enrolledStudents.map((st: { id: string; name: string; username: string; email?: string }) => (
                    <div
                      key={st.id}
                      className="p-3 rounded-2xl bg-secondary/50 border border-border/50 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-foreground">{st.name}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {st.username} • {st.email || "No email"}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-success-surface text-success text-[10px] font-bold">
                        Enrolled
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              onClick={() => setEnrollClassId(null)}
              className="rounded-full"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!deleteClassId}
        onOpenChange={(open) => !open && setDeleteClassId(null)}
        title="Delete class?"
        description={`Delete "${deleteClassName}"? Scheduled sessions for this class will end.`}
        confirmLabel="Delete class"
        isDestructive={true}
        onConfirm={async () => {
          if (deleteClassId) {
            await deleteMutation.mutateAsync(deleteClassId);
          }
        }}
      />
    </div>
  );
}
