"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiFieldError, applyApiFieldErrors } from "@/lib/api-error";
import { z } from "zod";
import { FormLabel, FormError, inputErrorClass } from "@/components/ui/form-field";
import {
  Plus,
  Copy,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DataLoader } from "@/components/ui/data-loader";
import {
  TeacherHeading,
  TeacherSearch,
  TeacherStatus,
  TeacherViewSwitch,
  teacherAction,
  teacherActionDelete,
  teacherActionNeutral,
  teacherCard,
  teacherCardFooter,
  teacherNeutralBtn,
  teacherSuccess,
} from "./TeacherUI";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

interface StudentRecord {
  id: string;
  name: string;
  username: string;
  admissionNo: string;
  grade: string;
  email?: string;
  phone?: string;
  status?: "active" | "disabled";
  performanceScore: number;
  group: "weak" | "medium" | "excellent";
  guardian?: {
    name?: string;
    phone?: string;
    relation?: string;
  };
}

interface ClassOption {
  id: string;
  name: string;
}

const registerStudentSchema = z.object({
  name: z.string().min(2, "Full name must be at least 2 characters").trim(),
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username cannot exceed 30 characters")
    .regex(/^[a-z0-9_-]+$/, "Use lowercase letters, numbers, hyphens or underscores only")
    .trim(),
  password: z
    .string()
    .refine((val) => !val || val.length >= 8, {
      message: "Password must be at least 8 characters",
    })
    .optional(),
  grade: z.string().optional(),
  classId: z.string().optional(),
  email: z
    .string()
    .trim()
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Please enter a valid email address",
    })
    .optional(),
  phone: z.string().optional(),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
});

type RegisterStudentFormValues = z.infer<typeof registerStudentSchema>;

const editStudentSchema = z.object({
  name: z.string().min(2, "Full name must be at least 2 characters").trim(),
  email: z
    .string()
    .trim()
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Please enter a valid email address",
    })
    .optional(),
  phone: z.string().optional(),
  grade: z.string().optional(),
  status: z.enum(["active", "disabled"]),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
});

type EditStudentFormValues = z.infer<typeof editStudentSchema>;

export function TeacherStudentsView() {
  const { hasPermission } = useAuth();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState("");
  const [groupFilter, setGroupFilter] = React.useState<"all" | "excellent" | "medium" | "weak">("all");
  const [viewMode, setViewMode] = React.useState<"cards" | "table">("cards");

  // Modals state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editStudent, setEditStudent] = React.useState<StudentRecord | null>(null);
  const [deleteStudent, setDeleteStudent] = React.useState<StudentRecord | null>(null);
  const [resetStudent, setResetStudent] = React.useState<StudentRecord | null>(null);
  const [tempPassword, setTempPassword] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  // RHF Forms
  const registerForm = useForm<RegisterStudentFormValues>({
    mode: "all",
    resolver: zodResolver(registerStudentSchema) as unknown as Resolver<RegisterStudentFormValues>,
    defaultValues: {
      name: "",
      username: "",
      password: "",
      grade: "",
      classId: "",
      email: "",
      phone: "",
      guardianName: "",
      guardianPhone: "",
    },
  });

  const editForm = useForm<EditStudentFormValues>({
    mode: "all",
    resolver: zodResolver(editStudentSchema) as unknown as Resolver<EditStudentFormValues>,
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      grade: "",
      status: "active",
      guardianName: "",
      guardianPhone: "",
    },
  });

  // Fetch students
  const { data, isLoading } = useQuery({
    queryKey: ["students", "teacher-directory", user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/students?limit=250");
      if (!res.ok) throw new Error("Failed to load students");
      return res.json();
    },
  });

  const students: StudentRecord[] = data?.data || [];

  // Fetch teacher's classes for enrollment dropdown
  const { data: classesData } = useQuery({
    queryKey: ["classes", "teacher", user?.centerId],
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      if (!res.ok) return { data: [] };
      return res.json();
    },
  });

  const teacherClasses: ClassOption[] = (classesData?.data || []).map(
    (c: { id: string; name: string }) => ({ id: c.id, name: c.name })
  );

  // Create Student Mutation
  const createMutation = useMutation({
    mutationFn: async (values: RegisterStudentFormValues) => {
      const payload = {
        name: values.name,
        username: values.username.toLowerCase().trim(),
        password: values.password || undefined,
        email: values.email || undefined,
        phone: values.phone || undefined,
        grade: values.grade || undefined,
        classId: values.classId || undefined,
        guardian: values.guardianName
          ? { name: values.guardianName, phone: values.guardianPhone || "", relation: "Parent" }
          : undefined,
        role: "student",
      };

      const res = await fetch("/api/v1/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to register student", json.error?.fields);
      }
      return json;
    },
    onSuccess: (resData) => {
      toast.success("Student registered successfully");
      queryClient.invalidateQueries({ queryKey: ["students"] });
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      queryClient.invalidateQueries({ queryKey: ["analysis"] });
      setCreateOpen(false);
      registerForm.reset();
      if (resData.data?.temporaryPassword) {
        setTempPassword(resData.data.temporaryPassword);
      }
    },
    onError: (err: ApiFieldError) => {
      if (err.fields) {
        applyApiFieldErrors(err, registerForm.setError);
      } else if (err.message) {
        const msg = err.message.toLowerCase();
        if (msg.includes("username")) {
          registerForm.setError("username", { message: err.message });
        } else if (msg.includes("email")) {
          registerForm.setError("email", { message: err.message });
        } else if (msg.includes("phone")) {
          registerForm.setError("phone", { message: err.message });
        } else if (msg.includes("name")) {
          registerForm.setError("name", { message: err.message });
        }
      }
      toast.error(err.message || "Failed to register student");
    },
  });

  // Edit Student Mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: EditStudentFormValues }) => {
      const payload: Record<string, unknown> = {
        name: values.name,
        email: values.email || undefined,
        phone: values.phone || undefined,
        grade: values.grade || undefined,
        status: values.status,
        guardian: values.guardianName
          ? { name: values.guardianName, phone: values.guardianPhone || "", relation: "Parent" }
          : undefined,
      };

      const res = await fetch(`/api/v1/students/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to update student", json.error?.fields);
      }
      return json;
    },
    onSuccess: () => {
      toast.success("Student updated successfully");
      queryClient.invalidateQueries({ queryKey: ["students"] });
      setEditStudent(null);
    },
    onError: (err: ApiFieldError) => {
      if (err.fields) {
        applyApiFieldErrors(err, editForm.setError);
      } else if (err.message) {
        const msg = err.message.toLowerCase();
        if (msg.includes("email")) {
          editForm.setError("email", { message: err.message });
        } else if (msg.includes("phone")) {
          editForm.setError("phone", { message: err.message });
        } else if (msg.includes("name")) {
          editForm.setError("name", { message: err.message });
        }
      }
      toast.error(err.message || "Failed to update student");
    },
  });

  // Delete Student Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/students/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to delete student");
      return json;
    },
    onSuccess: () => {
      toast.success("Student removed successfully");
      queryClient.invalidateQueries({ queryKey: ["students"] });
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      setDeleteStudent(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // Reset Password Mutation
  const resetPasswordMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/students/${id}/reset-password`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to reset password");
      return json;
    },
    onSuccess: (resData) => {
      toast.success("Password reset successfully");
      setTempPassword(resData.data?.temporaryPassword || null);
      setResetStudent(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleOpenEdit = (st: StudentRecord) => {
    setEditStudent(st);
    editForm.reset({
      name: st.name || "",
      email: st.email || "",
      phone: st.phone || "",
      grade: st.grade || "",
      status: st.status || "active",
      guardianName: st.guardian?.name || "",
      guardianPhone: st.guardian?.phone || "",
    });
  };

  const handleCopy = () => {
    if (tempPassword) {
      navigator.clipboard.writeText(tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success("Password copied to clipboard");
    }
  };

  const filtered = students.filter((s) => {
    const matchesSearch =
      !search ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.username.toLowerCase().includes(search.toLowerCase()) ||
      (s.admissionNo && s.admissionNo.toLowerCase().includes(search.toLowerCase()));
    const matchesGroup = groupFilter === "all" || s.group === groupFilter;
    return matchesSearch && matchesGroup;
  });

  const excellentCount = students.filter((s) => s.group === "excellent").length;
  const mediumCount = students.filter((s) => s.group === "medium").length;
  const weakCount = students.filter((s) => s.group === "weak").length;

  return (
    <div className="space-y-5">
      <TeacherHeading
        title="Students"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {hasPermission("students.export") && (
              <button
                type="button"
                className={teacherNeutralBtn}
                onClick={() => window.open("/api/v1/students/export", "_blank")}
              >
                Export CSV
              </button>
            )}
            {hasPermission("students.create") && (
              <button
                type="button"
                className={teacherSuccess}
                onClick={() => {
                  registerForm.reset({
                    name: "",
                    username: "",
                    password: "",
                    grade: "",
                    classId: teacherClasses[0]?.id || "",
                    email: "",
                    phone: "",
                    guardianName: "",
                    guardianPhone: "",
                  });
                  setCreateOpen(true);
                }}
              >
                <Plus aria-hidden="true" className="size-4" /> Add student
              </button>
            )}
          </div>
        }
      />

      {/* Search, Filter Tabs & View Mode Switcher grouped */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap flex-1 items-center gap-3 min-w-0">
          <TeacherSearch label="Find a student" value={search} onChange={setSearch} />
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {(
              [
                { id: "all", label: "All", count: students.length },
                { id: "excellent", label: "Doing well", count: excellentCount },
                { id: "medium", label: "Good", count: mediumCount },
                { id: "weak", label: "Needs help", count: weakCount },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupFilter(tab.id)}
                className={cn(
                  "h-10 px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer",
                  groupFilter === tab.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded-full text-[10px]",
                    groupFilter === tab.id ? "bg-primary-foreground/20 text-primary-foreground" : "bg-secondary text-muted-foreground"
                  )}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        <TeacherViewSwitch value={viewMode} onChange={setViewMode} />
      </section>

      {/* Students Content (Cards or Table) */}
      {isLoading ? (
        <DataLoader text="Loading students…" minHeight="min-h-[260px]" />
      ) : filtered.length === 0 ? (
        <TeacherStatus>{students.length ? "No students match your filter." : "No students yet."}</TeacherStatus>
      ) : viewMode === "cards" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((st) => {
            const isEx = st.group === "excellent";
            const isWeak = st.group === "weak";
            const groupLabel = isEx ? "Doing well" : isWeak ? "Needs help" : "Good";
            const hasScore = st.performanceScore !== null && st.performanceScore !== undefined;
            const identifier = st.admissionNo || `@${st.username}`;

            return (
              <div key={st.id} className={teacherCard}>
                <div>
                  <h2 className="text-base font-bold text-foreground break-words">
                    <Link href={`/students/${st.username}`} className="hover:text-primary hover:underline">
                      {st.name}
                    </Link>
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground break-words">
                    {[identifier, st.grade, st.status !== "active" && st.status ? st.status : null].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-2 text-xs font-semibold">
                    {hasScore && <span className="text-foreground tabular-nums">{st.performanceScore}/100 · </span>}
                    <span className={isEx ? "text-success" : isWeak ? "text-warm" : "text-primary"}>
                      {groupLabel}
                    </span>
                  </p>
                </div>

                <div className={teacherCardFooter}>
                  <Link href={`/students/${st.username}`} className={teacherActionNeutral}>
                    Profile
                  </Link>
                  {hasPermission("analysis.viewStudents") && (
                    <Link href={`/analysis?studentId=${st.id}`} className={teacherActionNeutral}>
                      Report
                    </Link>
                  )}
                  {hasPermission("students.update") && (
                    <button type="button" onClick={() => handleOpenEdit(st)} className={teacherAction}>
                      Edit
                    </button>
                  )}
                  {hasPermission("students.resetPassword") && (
                    <button type="button" onClick={() => setResetStudent(st)} className={teacherAction}>
                      Reset password
                    </button>
                  )}
                  {hasPermission("students.delete") && (
                    <button type="button" onClick={() => setDeleteStudent(st)} className={teacherActionDelete}>
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-background rounded-2xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-card border-b border-border text-muted-foreground font-semibold">
                <tr>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Grade</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((st) => {
                  const isEx = st.group === "excellent";
                  const isWeak = st.group === "weak";
                  const hasScore = st.performanceScore !== null && st.performanceScore !== undefined;
                  return (
                    <tr key={st.id} className="hover:bg-card transition-colors">
                      <td className="py-3 px-4">
                        <Link
                          href={`/students/${st.username}`}
                          className="font-semibold text-foreground hover:text-primary hover:underline block break-words"
                        >
                          {st.name}
                        </Link>
                        <span className="text-xs text-muted-foreground">@{st.username}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                        {st.admissionNo || "—"}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {st.grade || "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">
                        {hasScore ? `${st.performanceScore}/100` : "—"}
                      </td>
                      <td className="py-3 px-4">
                        <span className={cn("text-xs font-semibold", isEx ? "text-success" : isWeak ? "text-warm" : "text-primary")}>
                          {isEx ? "Doing well" : isWeak ? "Needs help" : "Good"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-3">
                          <Link href={`/students/${st.username}`} className={teacherActionNeutral}>Profile</Link>
                          {hasPermission("analysis.viewStudents") && (
                            <Link href={`/analysis?studentId=${st.id}`} className={teacherActionNeutral}>Report</Link>
                          )}
                          {hasPermission("students.update") && (
                            <button type="button" onClick={() => handleOpenEdit(st)} className={teacherAction}>Edit</button>
                          )}
                          {hasPermission("students.resetPassword") && (
                            <button type="button" onClick={() => setResetStudent(st)} className={teacherAction}>Reset password</button>
                          )}
                          {hasPermission("students.delete") && (
                            <button type="button" onClick={() => setDeleteStudent(st)} className={teacherActionDelete}>Delete</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Register Student Dialog */}
      <Dialog open={createOpen} onOpenChange={(open) => {
        setCreateOpen(open);
        if (!open) registerForm.reset();
      }}>
        <DialogContent className="sm:max-w-lg rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-foreground">Add student</DialogTitle>
          </DialogHeader>
          <form onSubmit={registerForm.handleSubmit((values) => createMutation.mutate(values), () => toast.error("Please fill in all required fields correctly"))} className="space-y-3.5 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Full Name" required />
                <input
                  type="text"
                  placeholder="e.g. Kasun Bandara"
                  {...registerForm.register("name")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!registerForm.formState.errors.name)
                  )}
                />
                <FormError message={registerForm.formState.errors.name?.message} />
              </div>
              <div>
                <FormLabel label="Username" required />
                <input
                  type="text"
                  placeholder="e.g. kasun2026"
                  {...registerForm.register("username")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!registerForm.formState.errors.username)
                  )}
                />
                <FormError message={registerForm.formState.errors.username?.message} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Initial Password" optional />
                <input
                  type="password"
                  placeholder="e.g. Min 8 chars (or leave empty)"
                  {...registerForm.register("password")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!registerForm.formState.errors.password)
                  )}
                />
                <FormError message={registerForm.formState.errors.password?.message} />
              </div>
              <div>
                <FormLabel label="Grade / Level" optional />
                <input
                  type="text"
                  placeholder="e.g. Grade 11"
                  {...registerForm.register("grade")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!registerForm.formState.errors.grade)
                  )}
                />
                <FormError message={registerForm.formState.errors.grade?.message} />
              </div>
            </div>

            {/* Class Assignment Dropdown */}
            <div>
              <FormLabel label="Enroll into Class" optional />
              <select
                {...registerForm.register("classId")}
                className="w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground"
              >
                <option value="">-- No class enrollment now --</option>
                {teacherClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Email Address" optional />
                <input
                  type="email"
                  placeholder="e.g. kasun@example.com"
                  {...registerForm.register("email")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!registerForm.formState.errors.email)
                  )}
                />
                <FormError message={registerForm.formState.errors.email?.message} />
              </div>
              <div>
                <FormLabel label="Phone Number" optional />
                <input
                  type="text"
                  placeholder="e.g. 077 1234567"
                  {...registerForm.register("phone")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!registerForm.formState.errors.phone)
                  )}
                />
                <FormError message={registerForm.formState.errors.phone?.message} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-border/60">
              <div>
                <FormLabel label="Guardian Name" optional />
                <input
                  type="text"
                  placeholder="e.g. S. Bandara"
                  {...registerForm.register("guardianName")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!registerForm.formState.errors.guardianName)
                  )}
                />
                <FormError message={registerForm.formState.errors.guardianName?.message} />
              </div>
              <div>
                <FormLabel label="Guardian Phone" optional />
                <input
                  type="text"
                  placeholder="e.g. 071 9876543"
                  {...registerForm.register("guardianPhone")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!registerForm.formState.errors.guardianPhone)
                  )}
                />
                <FormError message={registerForm.formState.errors.guardianPhone?.message} />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} className="rounded-full text-xs">
                Cancel
              </Button>
              <Button
                type="submit"
                variant="success"
                disabled={createMutation.isPending}
                className="rounded-full font-semibold text-xs"
              >
                {createMutation.isPending ? "Adding…" : "Add student"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Student Dialog */}
      <Dialog open={!!editStudent} onOpenChange={(open) => {
        if (!open) {
          setEditStudent(null);
          editForm.reset();
        }
      }}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle>Edit student</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={editForm.handleSubmit(
              (values) => {
                if (editStudent) {
                  updateMutation.mutate({ id: editStudent.id, values });
                }
              },
              () => toast.error("Please fill in all required fields correctly")
            )}
            className="space-y-3 py-2"
          >
            <div>
              <FormLabel label="Full Name" required />
              <input
                type="text"
                placeholder="e.g. Kasun Bandara"
                {...editForm.register("name")}
                className={cn(
                  "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                  inputErrorClass(!!editForm.formState.errors.name)
                )}
              />
              <FormError message={editForm.formState.errors.name?.message} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Email" optional />
                <input
                  type="email"
                  placeholder="e.g. kasun@example.com"
                  {...editForm.register("email")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!editForm.formState.errors.email)
                  )}
                />
                <FormError message={editForm.formState.errors.email?.message} />
              </div>
              <div>
                <FormLabel label="Phone" optional />
                <input
                  type="text"
                  placeholder="e.g. 077 1234567"
                  {...editForm.register("phone")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!editForm.formState.errors.phone)
                  )}
                />
                <FormError message={editForm.formState.errors.phone?.message} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Grade / Level" optional />
                <input
                  type="text"
                  placeholder="e.g. Grade 11"
                  {...editForm.register("grade")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!editForm.formState.errors.grade)
                  )}
                />
                <FormError message={editForm.formState.errors.grade?.message} />
              </div>
              <div>
                <FormLabel label="Status" required />
                <select
                  {...editForm.register("status")}
                  className="w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground"
                >
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/60">
              <div>
                <FormLabel label="Guardian Name" optional />
                <input
                  type="text"
                  placeholder="e.g. S. Bandara"
                  {...editForm.register("guardianName")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!editForm.formState.errors.guardianName)
                  )}
                />
                <FormError message={editForm.formState.errors.guardianName?.message} />
              </div>
              <div>
                <FormLabel label="Guardian Phone" optional />
                <input
                  type="text"
                  placeholder="e.g. 071 9876543"
                  {...editForm.register("guardianPhone")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!editForm.formState.errors.guardianPhone)
                  )}
                />
                <FormError message={editForm.formState.errors.guardianPhone?.message} />
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditStudent(null)} className="rounded-full text-xs">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending}
                className="rounded-full bg-primary text-primary-foreground font-bold text-xs"
              >
                {updateMutation.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Student Confirmation */}
      <ConfirmDialog
        open={!!deleteStudent}
        onOpenChange={(open) => { if (!open) setDeleteStudent(null); }}
        title="Remove Student"
        description={`Are you sure you want to remove student "${deleteStudent?.name}" (@${deleteStudent?.username})? Their class enrollments will be set to inactive.`}
        confirmLabel="Remove Student"
        cancelLabel="Cancel"
        isDestructive={true}
        onConfirm={() => {
          if (deleteStudent) {
            deleteMutation.mutate(deleteStudent.id);
          }
        }}
      />

      {/* Reset Password Confirmation */}
      <ConfirmDialog
        open={!!resetStudent}
        onOpenChange={(open) => { if (!open) setResetStudent(null); }}
        title="Reset Student Password"
        description={`Generate a new temporary password for "${resetStudent?.name}" (@${resetStudent?.username})?`}
        confirmLabel="Generate New Password"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (resetStudent) {
            resetPasswordMutation.mutate(resetStudent.id);
          }
        }}
      />

      {/* Temporary Password Display Dialog */}
      <Dialog open={!!tempPassword} onOpenChange={() => setTempPassword(null)}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-foreground">Temporary Credentials</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-xs text-muted-foreground">
              Please copy and securely deliver this temporary password to the student. They will be prompted to choose a new password upon initial sign in.
            </p>
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-secondary/80 border border-border">
              <span className="font-mono font-bold text-sm text-foreground select-all tracking-wider">
                {tempPassword}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopy}
                className="rounded-full gap-1.5 text-xs text-primary font-bold hover:bg-primary/10"
              >
                {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={() => setTempPassword(null)}
              className="w-full rounded-full bg-primary text-primary-foreground font-bold text-xs"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
