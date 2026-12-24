"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiFieldError, applyApiFieldErrors } from "@/lib/api-error";
import { z } from "zod";
import { FormLabel, FormError, inputErrorClass } from "@/components/ui/form-field";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataLoader } from "@/components/ui/data-loader";
import {
  TeacherHeading,
  TeacherPagination,
  TeacherSearch,
  TeacherStatus,
  TeacherViewSwitch,
  formatGradeRange,
  teacherAction,
  teacherActionDelete,
  teacherCard,
  teacherCardFooter,
  teacherField,
  teacherSuccess,
} from "./TeacherUI";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface SubjectRecord {
  id: string;
  name: string;
  code: string;
  description: string;
  grades?: number[];
  status: "active" | "archived";
  createdAt: string;
}

const addSubjectSchema = z.object({
  name: z.string().min(2, "Subject name must be at least 2 characters").trim(),
  code: z.string().min(2, "Subject code must be at least 2 characters").max(10, "Subject code max 10 characters").trim().toUpperCase(),
  description: z.string().optional().or(z.literal("")),
  grades: z
    .array(z.coerce.number().min(6, "Grade must be between 6 and 12").max(12, "Grade must be between 6 and 12"))
    .min(1, "Please select at least one grade between 6 and 12"),
});
type AddSubjectFormData = z.infer<typeof addSubjectSchema>;

const editSubjectSchema = z.object({
  name: z.string().min(2, "Subject name must be at least 2 characters").trim(),
  code: z.string().min(2, "Subject code must be at least 2 characters").max(10, "Subject code max 10 characters").trim().toUpperCase(),
  description: z.string().optional().or(z.literal("")),
  grades: z
    .array(z.coerce.number().min(6, "Grade must be between 6 and 12").max(12, "Grade must be between 6 and 12"))
    .min(1, "Please select at least one grade between 6 and 12"),
});
type EditSubjectFormData = z.infer<typeof editSubjectSchema>;

export function TeacherSubjectsView() {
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
  const [editSubject, setEditSubject] = React.useState<SubjectRecord | null>(null);
  const [deleteSubject, setDeleteSubject] = React.useState<SubjectRecord | null>(null);

  // React Hook Form for Add Subject
  const addForm = useForm<AddSubjectFormData>({
    resolver: zodResolver(addSubjectSchema) as unknown as Resolver<AddSubjectFormData>,
    defaultValues: { name: "", code: "", description: "", grades: [6, 7, 8, 9, 10, 11] },
  });

  // React Hook Form for Edit Subject
  const editForm = useForm<EditSubjectFormData>({
    resolver: zodResolver(editSubjectSchema) as unknown as Resolver<EditSubjectFormData>,
    defaultValues: { name: "", code: "", description: "", grades: [6, 7, 8, 9, 10, 11] },
  });

  // Fetch subjects
  const { data: subjectsData, isLoading } = useQuery({
    queryKey: ["subjects", page, debouncedSearch, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "12",
      });
      if (debouncedSearch) params.append("search", debouncedSearch);
      if (statusFilter) params.append("status", statusFilter);
      const res = await fetch(`/api/v1/subjects?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load subjects");
      return res.json();
    },
  });

  const subjects: SubjectRecord[] = subjectsData?.data || [];
  const meta = subjectsData?.meta || { total: 0, totalPages: 1 };

  // Create mutation
  const createMutation = useMutation({
    mutationFn: async (data: AddSubjectFormData) => {
      const res = await fetch("/api/v1/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to create subject", json.error?.fields);
      }
      return json;
    },
    onSuccess: () => {
      toast.success("Subject created successfully");
      queryClient.invalidateQueries({ queryKey: ["subjects"] });
      setCreateOpen(false);
      addForm.reset();
    },
    onError: (err: ApiFieldError) => {
      applyApiFieldErrors(err, addForm.setError);
      toast.error(err.message || "Failed to create subject");
    },
  });

  // Edit mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: EditSubjectFormData }) => {
      const res = await fetch(`/api/v1/subjects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to update subject", json.error?.fields);
      }
      return json;
    },
    onSuccess: () => {
      toast.success("Subject updated successfully");
      queryClient.invalidateQueries({ queryKey: ["subjects"] });
      setEditSubject(null);
    },
    onError: (err: ApiFieldError) => {
      applyApiFieldErrors(err, editForm.setError);
      toast.error(err.message || "Failed to update subject");
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/subjects/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to delete subject");
      return json;
    },
    onSuccess: () => {
      toast.success("Subject deleted successfully");
      queryClient.invalidateQueries({ queryKey: ["subjects"] });
      setDeleteSubject(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleOpenEdit = (sub: SubjectRecord) => {
    setEditSubject(sub);
    editForm.reset({
      name: sub.name,
      code: sub.code,
      description: sub.description || "",
      grades: sub.grades && sub.grades.length > 0 ? sub.grades : [6, 7, 8, 9, 10, 11],
    });
  };


  const addGrades = useWatch({ control: addForm.control, name: "grades" });
  const editGrades = useWatch({ control: editForm.control, name: "grades" });

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      <TeacherHeading title="Subjects" action={hasPermission("subjects.create") && (
        <button type="button" className={teacherSuccess} onClick={() => { addForm.reset(); setCreateOpen(true); }}>
          <Plus aria-hidden="true" className="size-4" /> Add subject
        </button>
      )} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap flex-1 items-center gap-3">
          <TeacherSearch label="Find a subject" value={search} onChange={setSearch} />
          <select aria-label="Status" value={statusFilter} className={`${teacherField} sm:w-auto`} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <TeacherViewSwitch value={viewMode} onChange={setViewMode} />
      </div>

      {/* 2. Subjects Catalog (Cards / Table) */}
      <section className="space-y-4">
        {isLoading ? (
          <DataLoader text="Loading subjects…" minHeight="min-h-[200px]" />
        ) : subjects.length === 0 ? (
          <TeacherStatus>{search || statusFilter ? "No subjects match your filter." : "No subjects yet."}</TeacherStatus>
        ) : viewMode === "cards" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjects.map((sub) => (
              <div key={sub.id} className={teacherCard}>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-foreground break-words">
                    {sub.name}
                  </h2>
                  <p className="text-sm text-muted-foreground break-words">
                    {[
                      sub.code,
                      formatGradeRange(sub.grades),
                      sub.status !== "active" ? sub.status : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                {(hasPermission("subjects.update") || hasPermission("subjects.delete")) && (
                  <div className={teacherCardFooter}>
                    {hasPermission("subjects.update") && (
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(sub)}
                        className={teacherAction}
                      >
                        Edit
                      </button>
                    )}
                    {hasPermission("subjects.delete") && (
                      <button
                        type="button"
                        onClick={() => setDeleteSubject(sub)}
                        className={teacherActionDelete}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          /* Table View */
          <div className="bg-background rounded-2xl border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-card border-b border-border text-muted-foreground font-semibold">
                  <tr>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Grades</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {subjects.map((sub) => (
                    <tr key={sub.id} className="hover:bg-card transition-colors">
                      <td className="py-3 px-4 font-semibold text-foreground break-words">
                        {sub.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-foreground">
                        {sub.code}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {formatGradeRange(sub.grades)}
                      </td>
                      <td className="py-3 px-4 capitalize text-muted-foreground">
                        {sub.status}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-3">
                          {hasPermission("subjects.update") && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(sub)}
                              className={teacherAction}
                            >
                              Edit
                            </button>
                          )}
                          {hasPermission("subjects.delete") && (
                            <button
                              type="button"
                              onClick={() => setDeleteSubject(sub)}
                              className={teacherActionDelete}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <TeacherPagination page={page} totalPages={meta.totalPages} onPageChange={setPage} />
      </section>

      {/* Create Subject Dialog */}
      <Dialog open={createOpen} onOpenChange={(open) => { setCreateOpen(open); if (!open) addForm.reset(); }}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle>Add subject</DialogTitle>
          </DialogHeader>
          <form onSubmit={addForm.handleSubmit((data) => createMutation.mutate(data))} className="space-y-4 py-2 text-xs">
            <div className="space-y-1">
              <FormLabel label="Subject Name" required />
              <Input
                type="text"
                placeholder="e.g. Combined Mathematics"
                {...addForm.register("name")}
                className={cn("w-full h-9 px-3 rounded-xl bg-secondary/50 border text-xs focus:outline-none focus:ring-1 focus:ring-primary", inputErrorClass(addForm.formState.errors.name))}
              />
              <FormError message={addForm.formState.errors.name?.message} />
            </div>
            <div className="space-y-1">
              <FormLabel label="Subject Code" required />
              <Input
                type="text"
                placeholder="e.g. MATH-101"
                {...addForm.register("code")}
                className={cn("w-full h-9 px-3 rounded-xl bg-secondary/50 border text-xs focus:outline-none focus:ring-1 focus:ring-primary uppercase", inputErrorClass(addForm.formState.errors.code))}
              />
              <FormError message={addForm.formState.errors.code?.message} />
            </div>
            <div className="space-y-1.5">
              <FormLabel label="Applicable Grades (Grades 06 - 12)" required />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[6, 7, 8, 9, 10, 11, 12].map((g) => {
                  const currentGrades = addGrades || [];
                  const isSelected = currentGrades.includes(g);
                  return (
                    <button
                      type="button"
                      key={g}
                      onClick={() => {
                        const updated = isSelected
                          ? currentGrades.filter((x) => x !== g)
                          : [...currentGrades, g].sort((a, b) => a - b);
                        addForm.setValue("grades", updated, { shouldValidate: true });
                      }}
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-bold transition-all",
                        isSelected
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-secondary text-muted-foreground hover:bg-secondary/80 border border-border/60"
                      )}
                    >
                      Grade {g < 10 ? `0${g}` : g}
                    </button>
                  );
                })}
              </div>
              <FormError message={addForm.formState.errors.grades?.message} />
            </div>

            <div className="space-y-1">
              <FormLabel label="Description" optional />
              <textarea
                placeholder="e.g. Comprehensive curriculum covering calculus, statistics and algebra..."
                rows={3}
                {...addForm.register("description")}
                className={cn("w-full p-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary resize-none", inputErrorClass(addForm.formState.errors.description))}
              />
              <FormError message={addForm.formState.errors.description?.message} />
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
                {createMutation.isPending ? "Adding…" : "Add subject"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Subject Dialog */}
      <Dialog open={!!editSubject} onOpenChange={(open) => !open && setEditSubject(null)}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle>Edit subject</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={editForm.handleSubmit((data) => {
              if (editSubject) {
                updateMutation.mutate({ id: editSubject.id, data });
              }
            })}
            className="space-y-4 py-2 text-xs"
          >
            <div className="space-y-1">
              <FormLabel label="Subject Name" required />
              <Input
                type="text"
                placeholder="e.g. Combined Mathematics"
                {...editForm.register("name")}
                className={cn("w-full h-9 px-3 rounded-xl bg-secondary/50 border text-xs focus:outline-none focus:ring-1 focus:ring-primary", inputErrorClass(editForm.formState.errors.name))}
              />
              <FormError message={editForm.formState.errors.name?.message} />
            </div>
            <div className="space-y-1">
              <FormLabel label="Subject Code" required />
              <Input
                type="text"
                placeholder="e.g. MATH-101"
                {...editForm.register("code")}
                className={cn("w-full h-9 px-3 rounded-xl bg-secondary/50 border text-xs focus:outline-none focus:ring-1 focus:ring-primary uppercase", inputErrorClass(editForm.formState.errors.code))}
              />
              <FormError message={editForm.formState.errors.code?.message} />
            </div>
            <div className="space-y-1.5">
              <FormLabel label="Applicable Grades (Grades 06 - 12)" required />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[6, 7, 8, 9, 10, 11, 12].map((g) => {
                  const currentGrades = editGrades || [];
                  const isSelected = currentGrades.includes(g);
                  return (
                    <button
                      type="button"
                      key={g}
                      onClick={() => {
                        const updated = isSelected
                          ? currentGrades.filter((x) => x !== g)
                          : [...currentGrades, g].sort((a, b) => a - b);
                        editForm.setValue("grades", updated, { shouldValidate: true });
                      }}
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-bold transition-all",
                        isSelected
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-secondary text-muted-foreground hover:bg-secondary/80 border border-border/60"
                      )}
                    >
                      Grade {g < 10 ? `0${g}` : g}
                    </button>
                  );
                })}
              </div>
              <FormError message={editForm.formState.errors.grades?.message} />
            </div>

            <div className="space-y-1">
              <FormLabel label="Description" optional />
              <textarea
                placeholder="e.g. Comprehensive curriculum covering calculus, statistics and algebra..."
                rows={3}
                {...editForm.register("description")}
                className={cn("w-full p-3 rounded-xl bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-1 focus:ring-primary resize-none", inputErrorClass(editForm.formState.errors.description))}
              />
              <FormError message={editForm.formState.errors.description?.message} />
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditSubject(null)} className="rounded-full text-xs">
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

      {/* Delete Subject Confirmation */}
      <ConfirmDialog
        open={!!deleteSubject}
        onOpenChange={(open) => { if (!open) setDeleteSubject(null); }}
        title="Delete subject?"
        description={`Delete ${deleteSubject?.name || "this subject"}? Subjects linked to active classes or tests cannot be deleted.`}
        confirmLabel="Delete subject"
        isDestructive={true}
        onConfirm={() => {
          if (deleteSubject) deleteMutation.mutate(deleteSubject.id);
        }}
      />
    </div>
  );
}
