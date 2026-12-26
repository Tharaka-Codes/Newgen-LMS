"use client";

import { useSeenNotices } from "@/components/layout/StudentUpdates";

import { usePagedList } from "@/components/shared/usePagedList";

import Link from "next/link";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWatch, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { announcementInputSchema } from "@/core/schemas";
import { formatLocalDate } from "@/lib/format";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { ConfirmAction, FormSheet } from "@/components/shared/FormSheet";
import { FieldWrapper, TextField } from "@/components/shared/TextField";
import { LoadingState } from "@/components/shared/StateBlocks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type NoticeValues = z.input<typeof announcementInputSchema>;

interface NoticeRow {
  id: string;
  scope: string;
  classId: string | null;
  title: string;
  body: string;
  publishedAt: string;
  resultAssessmentId?: string;
  canManage: boolean;
}

export default function AnnouncementsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<NoticeRow | null>(null);
  const [deleting, setDeleting] = React.useState<NoticeRow | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/v1/auth/me");
      const json = await res.json();
      return json.data as { activeRole: string };
    },
  });

  const role = meQuery.data?.activeRole ?? null;
  const isTeacher = role === "teacher";
  const canPost =
    meQuery.isSuccess &&
    role !== null &&
    ["super_admin", "owner", "branch_admin", "teacher"].includes(role);

  const classesQuery = useQuery({
    queryKey: ["classes-picker"],
    enabled: isTeacher,
    queryFn: async () => {
      const res = await fetch("/api/v1/classes");
      if (!res.ok) return [] as Array<{ id: string; title: string }>;
      const json = await res.json();
      return (json.data?.classes ?? []) as Array<{ id: string; title: string }>;
    },
  });

  const query = usePagedList<NoticeRow>("announcements", "announcements", "notices", "audiences", ["class","center","organization","platform"]);

  const defaultScope: NoticeValues["scope"] =
    role === "super_admin"
      ? "platform"
      : role === "owner" || role === "branch_admin"
      ? "center"
      : "class";

  const form = useForm<NoticeValues>({
    resolver: zodResolver(announcementInputSchema),
    defaultValues: { scope: defaultScope, title: "", body: "", audience: ["all"] },
  });
  const fields = useWatch({ control: form.control });

  function openCreate() {
    setEditing(null);
    form.reset({
      scope: defaultScope,
      classId: isTeacher ? classesQuery.data?.[0]?.id : undefined,
      title: "",
      body: "",
      audience: ["all"],
    });
    setOpen(true);
  }

  function openEdit(n: NoticeRow) {
    setEditing(n);
    form.reset({
      scope: n.scope as NoticeValues["scope"],
      classId: n.classId ?? undefined,
      title: n.title,
      body: n.body,
      audience: ["all"],
    });
    setOpen(true);
  }

  async function onSubmit(values: NoticeValues) {
    if (editing) {
      const res = await fetch(`/api/v1/announcements/${editing.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: values.title, body: values.body }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not update notice.");
        return;
      }
      toast.success("Notice updated");
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ["announcements"] });
      return;
    }

    const res = await fetch("/api/v1/announcements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...values, scope: defaultScope }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || "Could not post notice.");
      return;
    }
    toast.success("Notice posted");
    form.reset();
    setOpen(false);
    await qc.invalidateQueries({ queryKey: ["announcements"] });
  }

  async function handleDelete() {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/v1/announcements/${deleting.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not delete notice.");
        return;
      }
      toast.success("Notice deleted");
      setDeleting(null);
      await qc.invalidateQueries({ queryKey: ["announcements"] });
    } finally {
      setIsDeleting(false);
    }
  }

  useSeenNotices(query.data);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notices"
        action={
          canPost ? (
            <ActionButton intent="primary" onClick={openCreate}>
              Post notice
            </ActionButton>
          ) : undefined
        }
      />
      {query.controls}

      {query.isLoading && <LoadingState rows={3} />}
      {query.data && query.data.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {query.data.map((n) => (
            <DataCard
              key={n.id}
              title={n.title}
              meta={n.body}
              highlight={formatLocalDate(n.publishedAt)}
              status={<StatusText tone="info">{n.scope}</StatusText>}
              actions={
                n.resultAssessmentId ? (
                  <ActionButton asChild intent="primary">
                    <Link href={`/marks?assessmentId=${n.resultAssessmentId}`}>View marks</Link>
                  </ActionButton>
                ) : n.canManage ? (
                  <>
                    <ActionButton intent="edit" onClick={() => openEdit(n)}>
                      Edit
                    </ActionButton>
                    <ActionButton intent="destructive" onClick={() => setDeleting(n)}>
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
        open={canPost && open}
        onOpenChange={setOpen}
        title={editing ? "Edit notice" : "Post notice"}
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
              {editing ? "Save changes" : "Publish notice"}
            </ActionButton>
          </>
        }
      >
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          {isTeacher && !editing && (
            <FieldWrapper id="notice-class" label="Class" required>
              <Select
                value={fields.classId ?? ""}
                onValueChange={(v) => form.setValue("classId", v)}
              >
                <SelectTrigger className="h-12 w-full rounded-2xl border-input bg-card px-4 text-base">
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
          )}
          <TextField
            id="notice-title"
            label="Title"
            required
            error={form.formState.errors.title?.message}
            {...form.register("title")}
          />
          <FieldWrapper
            id="notice-body"
            label="Message"
            required
            error={form.formState.errors.body?.message}
          >
            <textarea
              id="notice-body"
              rows={5}
              className="w-full rounded-2xl border border-input bg-card p-4 text-[1.125rem] text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/25"
              {...form.register("body")}
            />
          </FieldWrapper>
        </form>
      </FormSheet>

      <ConfirmAction
        open={Boolean(deleting)}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete "${deleting?.title}"?`}
        description="This removes the notice from everyone's feed."
        confirmLabel="Delete"
        loading={isDeleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
