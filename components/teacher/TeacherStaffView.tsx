"use client";

import * as React from "react";
import { useAuth } from "@/hooks/useAuth";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiFieldError, applyApiFieldErrors } from "@/lib/api-error";
import { z } from "zod";
import { FormLabel, FormError, inputErrorClass } from "@/components/ui/form-field";
import {
  Plus,
  Copy,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataLoader } from "@/components/ui/data-loader";
import {
  TeacherHeading,
  TeacherPagination,
  TeacherSearch,
  TeacherStatus,
  TeacherViewSwitch,
  teacherAction,
  teacherActionDelete,
  teacherActionNeutral,
  teacherCard,
  teacherCardFooter,
  teacherField,
  teacherSuccess,
} from "./TeacherUI";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import {
  StaffClassAssessmentPicker,
  useStaffAssignmentOptions,
} from "@/components/shared/StaffClassAssessmentPicker";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface StaffRecord {
  id: string;
  name: string;
  username: string;
  email?: string;
  phone?: string;
  title: string;
  position: string;
  status: "active" | "disabled";
  joinedAt: string;
  permissions?: string[];
  assignedClasses?: Array<{ id: string; name: string }>;
  assignedClassIds?: string[];
  assignedAssessments?: Array<{ id: string; title: string }>;
  assignedAssessmentIds?: string[];
}

const addStaffSchema = z.object({
  name: z.string().min(2, "Full name must be at least 2 characters").trim(),
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username cannot exceed 30 characters")
    .regex(/^[a-z0-9_-]+$/, "Use lowercase letters, numbers, hyphens or underscores only")
    .trim(),
  email: z
    .string()
    .trim()
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Please enter a valid email address",
    })
    .optional(),
  phone: z.string().optional(),
  title: z.string().optional(),
  position: z.string().optional(),
  permissions: z.array(z.string()).default([]),
  assignedClassIds: z.array(z.string()).default([]),
  assignedAssessmentIds: z.array(z.string()).default([]),
});

type AddStaffFormValues = z.infer<typeof addStaffSchema>;

const editStaffSchema = z.object({
  name: z.string().min(2, "Full name must be at least 2 characters").trim(),
  email: z
    .string()
    .trim()
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Please enter a valid email address",
    })
    .optional(),
  phone: z.string().optional(),
  title: z.string().optional(),
  position: z.string().optional(),
  status: z.enum(["active", "disabled"]),
  permissions: z.array(z.string()).default([]),
  assignedClassIds: z.array(z.string()).default([]),
  assignedAssessmentIds: z.array(z.string()).default([]),
});

type EditStaffFormValues = z.infer<typeof editStaffSchema>;

export function TeacherStaffView() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [viewMode, setViewMode] = React.useState<"cards" | "table">("cards");

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Modals state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editStaff, setEditStaff] = React.useState<StaffRecord | null>(null);
  const [deleteStaff, setDeleteStaff] = React.useState<StaffRecord | null>(null);
  const [resetId, setResetId] = React.useState<string | null>(null);
  const [tempPassword, setTempPassword] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  // RHF Forms
  const addForm = useForm<AddStaffFormValues>({
    mode: "all",
    resolver: zodResolver(addStaffSchema) as unknown as Resolver<AddStaffFormValues>,
    defaultValues: {
      name: "",
      username: "",
      email: "",
      phone: "",
      title: "",
      position: "",
      permissions: [],
      assignedClassIds: [],
      assignedAssessmentIds: [],
    },
  });

  const editForm = useForm<EditStaffFormValues>({
    mode: "all",
    resolver: zodResolver(editStaffSchema) as unknown as Resolver<EditStaffFormValues>,
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      title: "",
      position: "",
      status: "active",
      permissions: [],
      assignedClassIds: [],
      assignedAssessmentIds: [],
    },
  });

  // Lazy, cached fetch of classes & class-linked assessments (only fetched when Add/Edit dialog opens)
  const { classList, assessmentList, isLoadingOptions } = useStaffAssignmentOptions(
    createOpen || Boolean(editStaff)
  );

  // Fetch staff
  const { data: staffData, isLoading } = useQuery({
    queryKey: ["staff", page, debouncedSearch, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "12",
      });
      if (debouncedSearch) params.append("search", debouncedSearch);
      if (statusFilter) params.append("status", statusFilter);
      const res = await fetch(`/api/v1/staff?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load staff");
      return res.json();
    },
  });

  const staffList: StaffRecord[] = staffData?.data || [];
  const meta = staffData?.meta || { total: 0, totalPages: 1 };

  // Create mutation
  const createMutation = useMutation({
    mutationFn: async (values: AddStaffFormValues) => {
      const res = await fetch("/api/v1/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          username: values.username.toLowerCase().trim(),
          email: values.email || undefined,
          phone: values.phone || undefined,
          assignedClassIds: values.assignedClassIds,
          assignedAssessmentIds: values.assignedAssessmentIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to add staff member", json.error?.fields);
      }
      return json;
    },
    onSuccess: (data) => {
      toast.success("Staff member created successfully");
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      setCreateOpen(false);
      addForm.reset();
      if (data.data?.temporaryPassword) {
        setTempPassword(data.data.temporaryPassword);
      }
    },
    onError: (err: ApiFieldError) => {
      if (err.fields) {
        applyApiFieldErrors(err, addForm.setError);
      } else if (err.message) {
        const msg = err.message.toLowerCase();
        if (msg.includes("username")) addForm.setError("username", { message: err.message });
        else if (msg.includes("email")) addForm.setError("email", { message: err.message });
        else if (msg.includes("phone")) addForm.setError("phone", { message: err.message });
        else if (msg.includes("name")) addForm.setError("name", { message: err.message });
      }
      toast.error(err.message || "Failed to add staff member");
    },
  });

  // Edit mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: EditStaffFormValues }) => {
      const res = await fetch(`/api/v1/staff/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          email: values.email || undefined,
          phone: values.phone || undefined,
          assignedClassIds: values.assignedClassIds,
          assignedAssessmentIds: values.assignedAssessmentIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to update staff", json.error?.fields);
      }
      return json;
    },
    onSuccess: () => {
      toast.success("Staff member updated successfully");
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      setEditStaff(null);
    },
    onError: (err: ApiFieldError) => {
      if (err.fields) {
        applyApiFieldErrors(err, editForm.setError);
      } else if (err.message) {
        const msg = err.message.toLowerCase();
        if (msg.includes("email")) editForm.setError("email", { message: err.message });
        else if (msg.includes("phone")) editForm.setError("phone", { message: err.message });
        else if (msg.includes("name")) editForm.setError("name", { message: err.message });
      }
      toast.error(err.message || "Failed to update staff member");
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/staff/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to remove staff member");
      return json;
    },
    onSuccess: () => {
      toast.success("Staff member removed successfully");
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      setDeleteStaff(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // Reset password mutation
  const resetPasswordMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/staff/${id}/reset-password`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to reset password");
      return json.data;
    },
    onSuccess: (data) => {
      toast.success("Temporary password generated");
      setResetId(null);
      if (data?.temporaryPassword) {
        setTempPassword(data.temporaryPassword);
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleOpenEdit = (st: StaffRecord) => {
    setEditStaff(st);
    editForm.reset({
      name: st.name || "",
      email: st.email || "",
      phone: st.phone || "",
      title: st.title || "",
      position: st.position || "",
      status: st.status || "active",
      permissions: st.permissions || [],
      assignedClassIds: st.assignedClassIds || (st.assignedClasses || []).map((c) => c.id) || [],
      assignedAssessmentIds: st.assignedAssessmentIds || (st.assignedAssessments || []).map((a) => a.id) || [],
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


  const addPermissions = useWatch({ control: addForm.control, name: "permissions" });
  const addAssignedClassIds = useWatch({ control: addForm.control, name: "assignedClassIds" });
  const addAssignedAssessmentIds = useWatch({ control: addForm.control, name: "assignedAssessmentIds" });
  const editPermissions = useWatch({ control: editForm.control, name: "permissions" });
  const editAssignedClassIds = useWatch({ control: editForm.control, name: "assignedClassIds" });
  const editAssignedAssessmentIds = useWatch({ control: editForm.control, name: "assignedAssessmentIds" });

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      <TeacherHeading title="Staff" action={hasPermission("staff.create") && (
        <button type="button" className={teacherSuccess} onClick={() => { addForm.reset({
          name: "", username: "", email: "", phone: "", title: "", position: "",
          permissions: ["students.create", "students.view", "students.update"],
        });
        setCreateOpen(true); }}>
          <Plus aria-hidden="true" className="size-4" /> Add staff
        </button>
      )} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap flex-1 items-center gap-3">
          <TeacherSearch label="Find staff" value={search} onChange={setSearch} />
          <select aria-label="Status" value={statusFilter} className={`${teacherField} sm:w-auto`} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>
        <TeacherViewSwitch value={viewMode} onChange={setViewMode} />
      </div>

      {/* Staff Directory (Cards / Table) */}
      <section className="space-y-4">
        {isLoading ? (
          <DataLoader text="Loading staff…" minHeight="min-h-[180px]" />
        ) : staffList.length === 0 ? (
          <TeacherStatus>{search || statusFilter ? "No staff match your filter." : "No staff yet."}</TeacherStatus>
        ) : viewMode === "cards" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {staffList.map((st) => {
              const classCount = st.assignedClasses?.length ?? 0;
              const testCount = st.assignedAssessments?.length ?? 0;
              const counts = [
                `${classCount} ${classCount === 1 ? "class" : "classes"}`,
                `${testCount} ${testCount === 1 ? "test" : "tests"}`,
                st.status !== "active" && st.status ? st.status : null,
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <div key={st.id} className={teacherCard}>
                  <div>
                    <h2 className="text-base font-bold text-foreground break-words">
                      <Link href={`/staff/${st.username}`} className="hover:text-primary hover:underline">
                        {st.name}
                      </Link>
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground break-words">
                      {[st.position || st.title || "Staff", `@${st.username}`].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground">{counts}</p>
                  </div>

                  <div className={teacherCardFooter}>
                    <Link href={`/staff/${st.username}`} className={teacherActionNeutral}>
                      Profile
                    </Link>
                    {hasPermission("staff.update") && (
                      <button type="button" onClick={() => handleOpenEdit(st)} className={teacherAction}>
                        Edit
                      </button>
                    )}
                    {hasPermission("staff.resetPassword") && (
                      <button type="button" onClick={() => setResetId(st.id)} className={teacherAction}>
                        Reset password
                      </button>
                    )}
                    {hasPermission("staff.delete") && (
                      <button type="button" onClick={() => setDeleteStaff(st)} className={teacherActionDelete}>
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
                    <th className="py-3 px-4">Staff</th>
                    <th className="py-3 px-4">Position</th>
                    <th className="py-3 px-4">Assignments</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {staffList.map((st) => {
                    const classCount = st.assignedClasses?.length ?? 0;
                    const testCount = st.assignedAssessments?.length ?? 0;
                    return (
                      <tr key={st.id} className="hover:bg-card transition-colors">
                        <td className="py-3 px-4">
                          <Link
                            href={`/staff/${st.username}`}
                            className="font-semibold text-foreground hover:text-primary hover:underline block break-words"
                          >
                            {st.name}
                          </Link>
                          <span className="text-xs text-muted-foreground">@{st.username}</span>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">
                          {st.position || st.title || "Staff"}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">
                          {classCount} {classCount === 1 ? "class" : "classes"} · {testCount} {testCount === 1 ? "test" : "tests"}
                        </td>
                        <td className="py-3 px-4 capitalize text-muted-foreground">
                          {st.status || "active"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-3">
                            <Link href={`/staff/${st.username}`} className={teacherActionNeutral}>
                              Profile
                            </Link>
                            {hasPermission("staff.update") && (
                              <button type="button" onClick={() => handleOpenEdit(st)} className={teacherAction}>
                                Edit
                              </button>
                            )}
                            {hasPermission("staff.resetPassword") && (
                              <button type="button" onClick={() => setResetId(st.id)} className={teacherAction}>
                                Reset password
                              </button>
                            )}
                            {hasPermission("staff.delete") && (
                              <button type="button" onClick={() => setDeleteStaff(st)} className={teacherActionDelete}>
                                Delete
                              </button>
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
        <TeacherPagination page={page} totalPages={meta.totalPages} onPageChange={setPage} />
      </section>

      {/* Create Staff Dialog */}
      <Dialog open={createOpen} onOpenChange={(open) => {
        setCreateOpen(open);
        if (!open) addForm.reset();
      }}>
        <DialogContent className="sm:max-w-2xl rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle>Add staff</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={addForm.handleSubmit(
              (values) => createMutation.mutate(values),
              () => toast.error("Please fill in all required fields correctly")
            )}
            className="space-y-3 py-2 text-xs"
          >
            <div>
              <FormLabel label="Full Name" required />
              <input
                type="text"
                placeholder="e.g. Nimal Fernando"
                {...addForm.register("name")}
                className={cn(
                  "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                  inputErrorClass(!!addForm.formState.errors.name)
                )}
              />
              <FormError message={addForm.formState.errors.name?.message} />
            </div>

            <div>
              <FormLabel label="Username" required />
              <input
                type="text"
                placeholder="e.g. nimal_evaluator"
                {...addForm.register("username")}
                className={cn(
                  "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                  inputErrorClass(!!addForm.formState.errors.username)
                )}
              />
              <FormError message={addForm.formState.errors.username?.message} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Email" optional />
                <input
                  type="email"
                  placeholder="e.g. nimal@example.com"
                  {...addForm.register("email")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!addForm.formState.errors.email)
                  )}
                />
                <FormError message={addForm.formState.errors.email?.message} />
              </div>
              <div>
                <FormLabel label="Phone" optional />
                <input
                  type="text"
                  placeholder="e.g. 077 1234567"
                  {...addForm.register("phone")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!addForm.formState.errors.phone)
                  )}
                />
                <FormError message={addForm.formState.errors.phone?.message} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FormLabel label="Title / Salutation" optional />
                <input
                  type="text"
                  placeholder="e.g. Assistant Teacher"
                  {...addForm.register("title")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!addForm.formState.errors.title)
                  )}
                />
                <FormError message={addForm.formState.errors.title?.message} />
              </div>
              <div>
                <FormLabel label="Position" optional />
                <input
                  type="text"
                  placeholder="e.g. Evaluator"
                  {...addForm.register("position")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!addForm.formState.errors.position)
                  )}
                />
                <FormError message={addForm.formState.errors.position?.message} />
              </div>
            </div>

            {/* Allow Permissions Section */}
            <div className="pt-2 border-t border-border/60 space-y-3">
              <label className="font-extrabold text-foreground block text-xs">
                Allow Permissions for:
              </label>

              {/* Student Permissions */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                  Student Management
                </span>
                <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-secondary/30 border border-border">
                  {[
                    { id: "students.create", label: "Add Student" },
                    { id: "students.view", label: "View Student" },
                    { id: "students.update", label: "Update Student" },
                    { id: "students.delete", label: "Delete Student" },
                  ].map((perm) => {
                    const currentPerms = addPermissions || [];
                    const isChecked = currentPerms.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className="flex items-center gap-2 cursor-pointer select-none text-[11px] font-semibold text-foreground hover:text-primary transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              const newPerms = new Set([...currentPerms, perm.id]);
                              if (perm.id !== "students.view") newPerms.add("students.view");
                              addForm.setValue("permissions", Array.from(newPerms));
                            } else {
                              let newPerms = currentPerms.filter((p) => p !== perm.id);
                              if (perm.id === "students.view") {
                                newPerms = newPerms.filter(
                                  (p) => !["students.create", "students.update", "students.delete"].includes(p)
                                );
                              }
                              addForm.setValue("permissions", newPerms);
                            }
                          }}
                          className="rounded size-3.5 border-border text-primary focus:ring-primary"
                        />
                        <span>{perm.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Attendance Permissions */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                  Attendance Management
                </span>
                <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-secondary/30 border border-border">
                  {[
                    { id: "attendance.view", label: "View Attendance" },
                    { id: "attendance.mark", label: "Mark Attendance" },
                    { id: "attendance.update", label: "Edit Attendance" },
                    { id: "attendance.delete", label: "Delete Attendance" },
                  ].map((perm) => {
                    const currentPerms = addPermissions || [];
                    const isChecked = currentPerms.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className="flex items-center gap-2 cursor-pointer select-none text-[11px] font-semibold text-foreground hover:text-primary transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              const newPerms = new Set([...currentPerms, perm.id]);
                              if (perm.id !== "attendance.view") newPerms.add("attendance.view");
                              if (perm.id === "attendance.mark") newPerms.add("attendance.create");
                              addForm.setValue("permissions", Array.from(newPerms));
                            } else {
                              let newPerms = currentPerms.filter((p) => p !== perm.id);
                              if (perm.id === "attendance.mark") {
                                newPerms = newPerms.filter((p) => p !== "attendance.create");
                              }
                              if (perm.id === "attendance.view") {
                                newPerms = newPerms.filter(
                                  (p) =>
                                    ![
                                      "attendance.mark",
                                      "attendance.create",
                                      "attendance.update",
                                      "attendance.delete",
                                    ].includes(p)
                                );
                              }
                              addForm.setValue("permissions", newPerms);
                            }
                          }}
                          className="rounded size-3.5 border-border text-primary focus:ring-primary"
                        />
                        <span>{perm.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Assign to Classes & Filtered Assessments */}
            <StaffClassAssessmentPicker
              classes={classList}
              assessments={assessmentList}
              isLoading={isLoadingOptions}
              selectedClassIds={addAssignedClassIds || []}
              selectedAssessmentIds={addAssignedAssessmentIds || []}
              onChangeClasses={(nextClasses, nextAssessments) => {
                addForm.setValue("assignedClassIds", nextClasses);
                addForm.setValue("assignedAssessmentIds", nextAssessments);
              }}
              onChangeAssessments={(nextAssessments) => {
                addForm.setValue("assignedAssessmentIds", nextAssessments);
              }}
            />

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
                {createMutation.isPending ? "Adding…" : "Add staff"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Staff Dialog */}
      <Dialog open={!!editStaff} onOpenChange={(open) => {
        if (!open) {
          setEditStaff(null);
          editForm.reset();
        }
      }}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-foreground">Edit Staff Member</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={editForm.handleSubmit(
              (values) => {
                if (editStaff) {
                  updateMutation.mutate({ id: editStaff.id, values });
                }
              },
              () => toast.error("Please fill in all required fields correctly")
            )}
            className="space-y-3 py-2 text-xs"
          >
            <div>
              <FormLabel label="Full Name" required />
              <input
                type="text"
                placeholder="e.g. Nimal Fernando"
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
                  placeholder="e.g. nimal@example.com"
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
                <FormLabel label="Title / Salutation" optional />
                <input
                  type="text"
                  placeholder="e.g. Assistant Teacher"
                  {...editForm.register("title")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!editForm.formState.errors.title)
                  )}
                />
                <FormError message={editForm.formState.errors.title?.message} />
              </div>
              <div>
                <FormLabel label="Position" optional />
                <input
                  type="text"
                  placeholder="e.g. Evaluator"
                  {...editForm.register("position")}
                  className={cn(
                    "w-full h-9 px-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary",
                    inputErrorClass(!!editForm.formState.errors.position)
                  )}
                />
                <FormError message={editForm.formState.errors.position?.message} />
              </div>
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

            {/* Allow Permissions Section */}
            <div className="pt-2 border-t border-border/60 space-y-3">
              <label className="font-extrabold text-foreground block text-xs">
                Allow Permissions for:
              </label>

              {/* Student Permissions */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                  Student Management
                </span>
                <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-secondary/30 border border-border">
                  {[
                    { id: "students.create", label: "Add Student" },
                    { id: "students.view", label: "View Student" },
                    { id: "students.update", label: "Update Student" },
                    { id: "students.delete", label: "Delete Student" },
                  ].map((perm) => {
                    const currentPerms = editPermissions || [];
                    const isChecked = currentPerms.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className="flex items-center gap-2 cursor-pointer select-none text-[11px] font-semibold text-foreground hover:text-primary transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              const newPerms = new Set([...currentPerms, perm.id]);
                              if (perm.id !== "students.view") newPerms.add("students.view");
                              editForm.setValue("permissions", Array.from(newPerms));
                            } else {
                              let newPerms = currentPerms.filter((p) => p !== perm.id);
                              if (perm.id === "students.view") {
                                newPerms = newPerms.filter(
                                  (p) => !["students.create", "students.update", "students.delete"].includes(p)
                                );
                              }
                              editForm.setValue("permissions", newPerms);
                            }
                          }}
                          className="rounded size-3.5 border-border text-primary focus:ring-primary"
                        />
                        <span>{perm.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Attendance Permissions */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                  Attendance Management
                </span>
                <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-secondary/30 border border-border">
                  {[
                    { id: "attendance.view", label: "View Attendance" },
                    { id: "attendance.mark", label: "Mark Attendance" },
                    { id: "attendance.update", label: "Edit Attendance" },
                    { id: "attendance.delete", label: "Delete Attendance" },
                  ].map((perm) => {
                    const currentPerms = editPermissions || [];
                    const isChecked = currentPerms.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className="flex items-center gap-2 cursor-pointer select-none text-[11px] font-semibold text-foreground hover:text-primary transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              const newPerms = new Set([...currentPerms, perm.id]);
                              if (perm.id !== "attendance.view") newPerms.add("attendance.view");
                              if (perm.id === "attendance.mark") newPerms.add("attendance.create");
                              editForm.setValue("permissions", Array.from(newPerms));
                            } else {
                              let newPerms = currentPerms.filter((p) => p !== perm.id);
                              if (perm.id === "attendance.mark") {
                                newPerms = newPerms.filter((p) => p !== "attendance.create");
                              }
                              if (perm.id === "attendance.view") {
                                newPerms = newPerms.filter(
                                  (p) =>
                                    ![
                                      "attendance.mark",
                                      "attendance.create",
                                      "attendance.update",
                                      "attendance.delete",
                                    ].includes(p)
                                );
                              }
                              editForm.setValue("permissions", newPerms);
                            }
                          }}
                          className="rounded size-3.5 border-border text-primary focus:ring-primary"
                        />
                        <span>{perm.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Assign to Classes & Filtered Assessments */}
            <StaffClassAssessmentPicker
              classes={classList}
              assessments={assessmentList}
              isLoading={isLoadingOptions}
              selectedClassIds={editAssignedClassIds || []}
              selectedAssessmentIds={editAssignedAssessmentIds || []}
              onChangeClasses={(nextClasses, nextAssessments) => {
                editForm.setValue("assignedClassIds", nextClasses);
                editForm.setValue("assignedAssessmentIds", nextAssessments);
              }}
              onChangeAssessments={(nextAssessments) => {
                editForm.setValue("assignedAssessmentIds", nextAssessments);
              }}
            />

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditStaff(null)} className="rounded-full text-xs">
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

      {/* Delete Staff Confirmation */}
      <ConfirmDialog
        open={!!deleteStaff}
        onOpenChange={(open) => { if (!open) setDeleteStaff(null); }}
        title="Remove Staff Member"
        description={`Are you sure you want to remove ${deleteStaff?.name}? Note: deletion will be blocked if this staff member is assigned as evaluator on active assessments with pending marks.`}
        confirmLabel="Remove Staff"
        isDestructive={true}
        onConfirm={() => {
          if (deleteStaff) deleteMutation.mutate(deleteStaff.id);
        }}
      />

      {/* Reset Password Confirmation */}
      <ConfirmDialog
        open={!!resetId}
        onOpenChange={(open) => { if (!open) setResetId(null); }}
        title="Reset Password"
        description="Are you sure you want to generate a new temporary password for this staff member?"
        confirmLabel="Reset"
        isDestructive={false}
        onConfirm={() => {
          if (resetId) resetPasswordMutation.mutate(resetId);
        }}
      />

      {/* Display Temporary Password */}
      <Dialog open={!!tempPassword} onOpenChange={() => setTempPassword(null)}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-foreground">Temporary Password Generated</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-xs text-muted-foreground">
              Please share this temporary password with the staff member. They will be prompted to change it upon login.
            </p>
            <div className="p-4 rounded-2xl bg-secondary border border-border flex items-center justify-between gap-2">
              <span className="font-mono text-base font-bold text-foreground select-all">{tempPassword}</span>
              <Button size="sm" variant="ghost" onClick={handleCopy} className="rounded-full size-8 p-0">
                {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setTempPassword(null)} className="rounded-full bg-primary text-primary-foreground font-bold text-xs">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
