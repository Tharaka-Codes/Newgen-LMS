"use client";

import { useListFilters } from "@/components/shared/useListFilters";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { createCenterSchema } from "@/core/schemas";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { ConfirmAction, FormSheet } from "@/components/shared/FormSheet";
import { TextField } from "@/components/shared/TextField";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StateBlocks";

type CenterValues = z.input<typeof createCenterSchema>;

interface CenterRow {
  id: string;
  name: string;
  isMain: boolean;
  timezone: string;
  address: string;
  phone: string;
  status: string;
}

export default function CentersPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CenterRow | null>(null);
  const [deleting, setDeleting] = React.useState<CenterRow | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/v1/auth/me");
      const json = await res.json();
      return json.data as { activeRole: string };
    },
  });

  const isOwner = meQuery.isSuccess && meQuery.data.activeRole === "owner";

  const query = useQuery({
    queryKey: ["centers"],
    queryFn: async () => {
      const res = await fetch("/api/v1/centers");
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return json.data.centers as CenterRow[];
    },
  });

  const form = useForm<CenterValues>({
    resolver: zodResolver(createCenterSchema),
    defaultValues: { name: "", timezone: "Asia/Colombo", address: "", phone: "" },
  });

  function openCreate() {
    setEditing(null);
    form.reset({ name: "", timezone: "Asia/Colombo", address: "", phone: "" });
    setOpen(true);
  }

  function openEdit(c: CenterRow) {
    setEditing(c);
    form.reset({
      name: c.name,
      timezone: c.timezone || "Asia/Colombo",
      address: c.address || "",
      phone: c.phone || "",
    });
    setOpen(true);
  }

  async function onSubmit(values: CenterValues) {
    const url = editing ? `/api/v1/centers/${editing.id}` : "/api/v1/centers";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || "Could not save center.");
      return;
    }
    toast.success(editing ? "Center updated" : "Center added");
    form.reset();
    setOpen(false);
    await qc.invalidateQueries({ queryKey: ["centers"] });
  }

  async function handleDelete() {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/v1/centers/${deleting.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not delete center.");
        return;
      }
      toast.success("Center removed");
      setDeleting(null);
      await qc.invalidateQueries({ queryKey: ["centers"] });
    } finally {
      setIsDeleting(false);
    }
  }

  const list = useListFilters(query.data, "centers", s => s.name + " " + s.address + " " + s.phone, {
    types: s => s.isMain ? "Main center" : "Branch", statuses: s => s.status,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centers"
        action={
          isOwner ? (
            <ActionButton intent="primary" onClick={openCreate}>
              Add center
            </ActionButton>
          ) : undefined
        }
      />
      {list.controls}

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}

      {query.data && query.data.length === 0 && (
        <EmptyState
          title="No centers yet"
          description="Add a branch center to organize teachers, classes, and students."
          action={
            isOwner ? (
              <ActionButton intent="primary" onClick={openCreate}>
                Add center
              </ActionButton>
            ) : undefined
          }
        />
      )}

      {query.data && list.items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.items.map((c) => (
            <DataCard
              key={c.id}
              title={c.name}
              meta={`${c.timezone}${c.address ? ` • ${c.address}` : ""}`}
              status={
                <StatusText tone={c.isMain ? "success" : "neutral"}>
                  {c.isMain ? "Main center" : "Sub-center"}
                </StatusText>
              }
              actions={
                isOwner ? (
                  <>
                    <ActionButton intent="edit" onClick={() => openEdit(c)}>
                      Edit
                    </ActionButton>
                    {!c.isMain && (
                      <ActionButton intent="destructive" onClick={() => setDeleting(c)}>
                        Delete
                      </ActionButton>
                    )}
                  </>
                ) : undefined
              }
            />
          ))}
        </div>
      )}

      <FormSheet
        open={isOwner && open}
        onOpenChange={setOpen}
        title={editing ? "Edit center" : "Add sub-center"}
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
              {editing ? "Save changes" : "Add center"}
            </ActionButton>
          </>
        }
      >
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <TextField
            id="name"
            label="Center name"
            required
            error={form.formState.errors.name?.message}
            {...form.register("name")}
          />
          <TextField
            id="timezone"
            label="Timezone"
            error={form.formState.errors.timezone?.message}
            {...form.register("timezone")}
          />
          <TextField
            id="address"
            label="Address"
            error={form.formState.errors.address?.message}
            {...form.register("address")}
          />
          <TextField
            id="phone"
            label="Phone"
            error={form.formState.errors.phone?.message}
            {...form.register("phone")}
          />
        </form>
      </FormSheet>

      <ConfirmAction
        open={Boolean(deleting)}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="This archives the sub-center and removes it from active center lists."
        confirmLabel="Delete"
        loading={isDeleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
