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
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { DataLoader } from "@/components/ui/data-loader";
import {
  TeacherHeading,
  TeacherSearch,
  TeacherStatus,
  TeacherViewSwitch,
  teacherActionDelete,
  teacherCard,
  teacherCardFooter,
  teacherDate,
  teacherSuccess,
} from "./TeacherUI";

interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  audience: "center" | "classes";
  classes: string[];
  classIds: string[];
  pinned: boolean;
  publishAt: string;
  authorName: string;
  authorRole: string;
}

const announcementFormSchema = z
  .object({
    title: z.string().min(2, "Notice title must be at least 2 characters").trim(),
    body: z.string().min(5, "Notice details must be at least 5 characters").trim(),
    audience: z.enum(["center", "classes"]),
    selectedClassId: z.string().optional(),
    pinned: z.boolean().default(false),
  })
  .refine(
    (data) => {
      if (data.audience === "classes" && !data.selectedClassId) {
        return false;
      }
      return true;
    },
    {
      message: "Please select a target class batch",
      path: ["selectedClassId"],
    }
  );
type AnnouncementFormData = z.infer<typeof announcementFormSchema>;

export function TeacherAnnouncementsView() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState("");
  const [viewMode, setViewMode] = React.useState<"cards" | "table">("cards");
  const [createOpen, setCreateOpen] = React.useState(false);

  // Delete announcement state
  const [deleteNoticeId, setDeleteNoticeId] = React.useState<string | null>(null);
  const [deleteNoticeTitle, setDeleteNoticeTitle] = React.useState("");

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/announcements/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to delete announcement");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["announcements"] });
      setDeleteNoticeId(null);
      setDeleteNoticeTitle("");
      toast.success("Announcement deleted successfully");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to delete announcement");
    },
  });

  // React Hook Form
  const form = useForm<AnnouncementFormData>({
    resolver: zodResolver(announcementFormSchema) as unknown as Resolver<AnnouncementFormData>,
    defaultValues: {
      title: "",
      body: "",
      audience: "center",
      selectedClassId: "",
      pinned: false,
    },
  });

  // Fetch announcements
  const { data, isLoading } = useQuery({
    queryKey: ["announcements", search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.append("search", search);
      const res = await fetch(`/api/v1/announcements?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load announcements");
      return res.json();
    },
  });

  const announcements: AnnouncementRecord[] = data?.data || [];

  // Classes for dropdown
  const { data: classesData } = useQuery({
    queryKey: ["classes-list"],
    queryFn: async () => (await fetch("/api/v1/classes")).json(),
  });

  // Create mutation
  const createMutation = useMutation({
    mutationFn: async (data: AnnouncementFormData) => {
      const res = await fetch("/api/v1/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: data.title,
          body: data.body,
          audience: data.audience,
          classIds: data.audience === "classes" && data.selectedClassId ? [data.selectedClassId] : [],
          pinned: data.pinned,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to post announcement", json.error?.fields);
      }
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["announcements"] });
      setCreateOpen(false);
      form.reset();
      toast.success("Announcement published successfully!");
    },
    onError: (err: ApiFieldError) => {
      applyApiFieldErrors(err, form.setError);
      toast.error(err.message || "Failed to post announcement");
    },
  });


  const formAudience = useWatch({ control: form.control, name: "audience" });
  const formPinned = useWatch({ control: form.control, name: "pinned" });

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      <TeacherHeading title="Notices" action={hasPermission("announcements.create") && (
        <button type="button" className={teacherSuccess} onClick={() => { setCreateOpen(true) }}>
          <Plus aria-hidden="true" className="size-4" /> Post notice
        </button>
      )} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TeacherSearch label="Find a notice" value={search} onChange={setSearch} />
        <TeacherViewSwitch value={viewMode} onChange={setViewMode} />
      </div>

      {/* Announcements Grid or Table */}
      {isLoading ? (
        <DataLoader text="Loading notices…" minHeight="min-h-[200px]" />
      ) : announcements.length === 0 ? (
        <TeacherStatus>{search ? "No notices match your search." : "No notices yet."}</TeacherStatus>
      ) : viewMode === "cards" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {announcements.map((ann) => {
            const audienceLabel = ann.audience === "center" ? "Entire center" : ann.classes.join(", ") || "Class";
            const meta = [ann.pinned ? "Pinned" : null, audienceLabel, ann.authorName, teacherDate(ann.publishAt) || ann.publishAt].filter(Boolean).join(" · ");
            return (
              <div key={ann.id} className={teacherCard}>
                <div>
                  <h2 className="text-base font-bold text-foreground break-words">
                    {ann.title}
                  </h2>
                  {meta && <p className="mt-1 text-xs text-muted-foreground break-words">{meta}</p>}
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed line-clamp-3 break-words">
                    {ann.body}
                  </p>
                </div>

                {hasPermission("announcements.delete") && (
                  <div className={teacherCardFooter}>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteNoticeId(ann.id);
                        setDeleteNoticeTitle(ann.title);
                      }}
                      className={teacherActionDelete}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-background border border-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-card text-muted-foreground font-semibold">
                  <th className="py-3 px-4">Notice</th>
                  <th className="py-3 px-4">Audience</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Author</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {announcements.map((ann) => (
                  <tr key={ann.id} className="hover:bg-card transition-colors">
                    <td className="py-3 px-4 max-w-sm">
                      <div className="font-semibold text-foreground break-words">{ann.title}</div>
                      <div className="text-xs text-muted-foreground line-clamp-1">{ann.body}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">
                      {ann.audience === "center" ? "Entire center" : ann.classes.join(", ") || "Class"}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {ann.pinned ? (
                        <span className="text-xs font-semibold text-warm">Pinned</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">Standard</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">
                      {ann.authorName}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {hasPermission("announcements.delete") && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteNoticeId(ann.id);
                            setDeleteNoticeTitle(ann.title);
                          }}
                          className={teacherActionDelete}
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Post Notice Modal */}
      <Dialog open={createOpen} onOpenChange={(open) => { setCreateOpen(open); if (!open) form.reset(); }}>
        <DialogContent className="max-w-lg rounded-3xl p-6 sm:p-8 bg-card border-border shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-extrabold text-foreground">
              Post notice
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Broadcast a message to your students or center members.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit((data) => createMutation.mutate(data))} className="space-y-4 pt-2">
            <div>
              <FormLabel label="Notice Title" required />
              <Input
                placeholder="e.g. Term 1 Revision Schedule Updates"
                {...form.register("title")}
                className={inputErrorClass(form.formState.errors.title)}
              />
              <FormError message={form.formState.errors.title?.message} />
            </div>

            <div>
              <FormLabel label="Audience" required />
              <Select
                {...form.register("audience")}
                className={inputErrorClass(form.formState.errors.audience)}
              >
                <option value="center">Entire Center</option>
                <option value="classes">Specific Class Batch</option>
              </Select>
              <FormError message={form.formState.errors.audience?.message} />
            </div>

            {formAudience === "classes" && (
              <div>
                <FormLabel label="Select Class Batch" required />
                <Select
                  {...form.register("selectedClassId")}
                  className={inputErrorClass(form.formState.errors.selectedClassId)}
                >
                  <option value="">Select a class batch...</option>
                  {(classesData?.data || []).map((cls: { id: string; name: string }) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </Select>
                <FormError message={form.formState.errors.selectedClassId?.message} />
              </div>
            )}

            <div>
              <FormLabel label="Notice Content" required />
              <Textarea
                rows={4}
                placeholder="e.g. Please be informed that extra classes will be conducted this Saturday from 9 AM to 12 PM..."
                {...form.register("body")}
                className={cn("rounded-2xl", inputErrorClass(form.formState.errors.body))}
              />
              <FormError message={form.formState.errors.body?.message} />
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-secondary">
              <div>
                <p className="text-xs font-bold text-foreground">Pin to top</p>
                <p className="text-[10px] text-muted-foreground">
                  Keep notice highlighted at top of students&apos; feeds
                </p>
              </div>
              <Switch
                checked={formPinned}
                onCheckedChange={(val) => form.setValue("pinned", val)}
              />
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
                {createMutation.isPending ? "Posting…" : "Post notice"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete notice Dialog */}
      <Dialog
        open={!!deleteNoticeId}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteNoticeId(null);
            setDeleteNoticeTitle("");
          }
        }}
      >
        <DialogContent className="max-w-md rounded-3xl p-6 sm:p-7 bg-card border-border shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold text-foreground">
              Delete notice
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-1">
              Are you sure you want to delete <span className="font-bold text-foreground">&quot;{deleteNoticeTitle}&quot;</span>? This bulletin will be removed for all enrolled students. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-4 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteNoticeId(null);
                setDeleteNoticeTitle("");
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
                if (deleteNoticeId) deleteMutation.mutate(deleteNoticeId);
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
