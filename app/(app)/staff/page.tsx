"use client";

import { useListFilters } from "@/components/shared/useListFilters";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWatch, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { personCreateSchema } from "@/core/schemas";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { ConfirmAction, FormSheet } from "@/components/shared/FormSheet";
import { FieldWrapper, TextField } from "@/components/shared/TextField";
import { EmptyState, LoadingState } from "@/components/shared/StateBlocks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type PersonValues = z.input<typeof personCreateSchema>;

interface PersonRow {
  id: string;
  displayName: string;
  login: string;
  email: string;
  phone: string;
  status: string;
  roles: string[];
  centers: Array<{ centerId: string; centerName: string; role: string; subjectIds: string[] }>;
}

export default function StaffPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PersonRow | null>(null);
  const [deleting, setDeleting] = React.useState<PersonRow | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [issuedCode, setIssuedCode] = React.useState<{ login: string; setupCode: string } | null>(null);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/v1/auth/me");
      const json = await res.json();
      return json.data as { userId: string; activeRole: string; centerId: string };
    },
  });

  const branch = meQuery.data?.activeRole === "branch_admin";
  const canManage = branch || meQuery.data?.activeRole === "owner";
  const peopleQuery = useQuery({
    queryKey: ["people"],
    queryFn: async () => {
      const res = await fetch("/api/v1/people");
      const json = await res.json();
      return json.data as {people: PersonRow[]; subjects: {id: string; name: string; centerId: string}[]};
    },
  });

  const centersQuery = useQuery({
    queryKey: ["centers"],
    queryFn: async () => {
      const res = await fetch("/api/v1/centers");
      const json = await res.json();
      return (json.data?.centers ?? []) as Array<{ id: string; name: string }>;
    },
  });

  const form = useForm<PersonValues>({
    resolver: zodResolver(personCreateSchema),
    defaultValues: { displayName: "", login: "", email: "", phone: "", role: "teacher", subjectIds: [], centerIds: branch && meQuery.data ? [meQuery.data.centerId] : [] },
  });
  const fields = useWatch({ control: form.control });

  const selectedCenters = fields.centerIds || [];

  function openCreate() {
    setEditing(null);
    setIssuedCode(null);
    form.reset({ displayName: "", login: "", email: "", phone: "", role: "teacher", subjectIds: [], centerIds: branch && meQuery.data ? [meQuery.data.centerId] : [] });
    setOpen(true);
  }

  function openEdit(p: PersonRow) {
    setEditing(p);
    setIssuedCode(null);
    const primaryRole = p.roles.find((r) => ["branch_admin", "teacher", "staff"].includes(r)) ?? "teacher";
    form.reset({
      displayName: p.displayName,
      login: p.login,
      email: p.email || "",
      phone: p.phone || "",
      subjectIds: Array.from(new Set(p.centers.flatMap(c => c.subjectIds))),
      role: primaryRole as PersonValues["role"],
      centerIds: Array.from(new Set(p.centers.map((c) => c.centerId))),
    });
    setOpen(true);
  }

  function toggleCenter(id: string) {
    const next = selectedCenters.includes(id)
      ? selectedCenters.filter((c) => c !== id)
      : [...selectedCenters, id];
    form.setValue("centerIds", next, { shouldValidate: true });
  }

  async function onSubmit(values: PersonValues) {
    values.subjectIds = (peopleQuery.data?.subjects ?? []).filter(s => values.role === "teacher" &&
      values.centerIds.includes(s.centerId) && values.subjectIds?.includes(s.id)).map(s => s.id);
    if (values.role === "teacher" && values.centerIds.some(id => !peopleQuery.data?.subjects.some(s =>
        id === s.centerId && values.subjectIds?.includes(s.id)))) {
      toast.error("Choose a subject for each center.");
      return;
    }
    if (editing) {
      const res = await fetch(`/api/v1/people/${editing.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName: values.displayName,
          email: values.email,
          phone: values.phone,
          role: values.role,
          centerIds: values.centerIds,
          subjectIds: values.subjectIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not update person.");
        return;
      }
      toast.success("Person updated");
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ["people"] });
      return;
    }

    const res = await fetch("/api/v1/people", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || "Could not add person.");
      return;
    }
    if (json.data.setupCode) {
      setIssuedCode({ login: json.data.login, setupCode: json.data.setupCode });
    } else {
      setOpen(false);
    }
    toast.success("Person assigned");
    form.reset();
    await qc.invalidateQueries({ queryKey: ["people"] });
  }

  async function handleDelete() {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/v1/people/${deleting.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not remove person.");
        return;
      }
      toast.success("Access revoked");
      setDeleting(null);
      await qc.invalidateQueries({ queryKey: ["people"] });
    } finally {
      setIsDeleting(false);
    }
  }

  const list = useListFilters(peopleQuery.data?.people, "people", s => s.displayName + " " + s.login + " " + s.email + " " + s.phone, {
    roles: s => s.roles, centers: s => s.centers.map(c => c.centerName),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="People"
        subtitle="Teachers, staff, and branch admins"
        action={
          canManage ? (
            <ActionButton intent="primary" onClick={openCreate}>
              {branch ? "Add teacher" : "Add person"}
            </ActionButton>
          ) : undefined
        }
      />
      {list.controls}

      {peopleQuery.isLoading && <LoadingState />}
      {peopleQuery.data?.people && peopleQuery.data?.people.length === 0 && (
        <EmptyState title="No staff or teachers yet" />
      )}
      {peopleQuery.data?.people && list.items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.items.map((p) => {
            const isOwnerRow = p.roles.includes("owner");
            const isSelf = p.id === meQuery.data?.userId;
            return (
              <DataCard
                key={p.id}
                title={p.displayName}
                meta={`${p.login} • ${p.centers.map((c) => c.centerName).join(", ")}`}
                status={
                  <StatusText tone={p.status === "active" ? "success" : "warning"}>
                    {p.roles.join(", ")}
                  </StatusText>
                }
                actions={
                  canManage && !isOwnerRow && (!branch || p.roles.includes("teacher")) ? (
                    <>
                      <ActionButton intent="edit" onClick={() => openEdit(p)}>
                        Edit
                      </ActionButton>
                      {!branch && !isSelf && (
                        <ActionButton intent="destructive" onClick={() => setDeleting(p)}>
                          Delete
                        </ActionButton>
                      )}
                    </>
                  ) : undefined
                }
              />
            );
          })}
        </div>
      )}

      <FormSheet
        open={canManage && open}
        onOpenChange={setOpen}
        title={issuedCode ? "Setup code" : branch ? (editing ? "Assign subjects" : "Add teacher") : editing ? "Edit person" : "Add person"}
        footer={
          issuedCode ? (
            <ActionButton intent="primary" onClick={() => setOpen(false)}>
              Done
            </ActionButton>
          ) : (
            <>
              <ActionButton intent="neutral" onClick={() => setOpen(false)}>
                Cancel
              </ActionButton>
              <ActionButton
                intent={editing ? "edit" : "primary"}
                loading={form.formState.isSubmitting}
                onClick={form.handleSubmit(onSubmit)}
              >
                {editing ? "Save changes" : "Save person"}
              </ActionButton>
            </>
          )
        }
      >
        {issuedCode ? (
          <div className="space-y-3 rounded-2xl border border-primary/30 bg-primary-soft p-5">
            <p className="text-base">
              Share this one-time setup code with <strong>{issuedCode.login}</strong>:
            </p>
            <p className="font-mono text-2xl font-bold text-primary">{issuedCode.setupCode}</p>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            {!(editing && branch) && <>
            <TextField
              id="person-name"
              label="Full name"
              required
              error={form.formState.errors.displayName?.message}
              {...form.register("displayName")}
            />
            {!editing && (
              <TextField
                id="person-login"
                label="Login ID"
                required
                error={form.formState.errors.login?.message}
                {...form.register("login")}
              />
            )}
            <TextField
              id="person-email"
              type="email"
              label="Email"
              error={form.formState.errors.email?.message}
              {...form.register("email")}
            />
            <TextField
              id="person-phone"
              label="Phone"
              error={form.formState.errors.phone?.message}
              {...form.register("phone")}
            />
            </>}
            {!branch && <>
            <FieldWrapper id="person-role" label="Role">
              <Select
                value={fields.role}
                onValueChange={(v) => form.setValue("role", v as PersonValues["role"])}
              >
                <SelectTrigger className="h-12 w-full rounded-2xl border-input bg-card px-4 text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="teacher">Teacher</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                  <SelectItem value="branch_admin">Branch Admin</SelectItem>
                </SelectContent>
              </Select>
            </FieldWrapper>
            <FieldWrapper
              id="person-centers"
              label="Assign centers"
              required
              error={form.formState.errors.centerIds?.message as string | undefined}
            >
              <div className="flex flex-wrap gap-2">
                {(centersQuery.data ?? []).map((c) => {
                  const active = selectedCenters.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCenter(c.id)}
                      className={`min-h-11 rounded-full border px-4 text-base font-semibold ${
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground"
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </FieldWrapper>
            </>}
            {fields.role === "teacher" && selectedCenters.map(centerId => {
              const options = (peopleQuery.data?.subjects ?? []).filter(s => s.centerId === centerId);
              return <fieldset className="space-y-2" key={centerId}>
                <legend className="font-semibold">Subjects · {centersQuery.data?.find(c => c.id === centerId)?.name}</legend>
                {!options.length && <p>Add a subject in Subjects first.</p>}
                <div className="flex flex-wrap gap-2">{options.map(s => {
                  const chosen = fields.subjectIds ?? [];
                  const active = chosen.includes(s.id);
                  return <button key={s.id} type="button" aria-pressed={active}
                    className="min-h-11 rounded-full border px-4 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    onClick={() => form.setValue("subjectIds", active ? chosen.filter(id => id !== s.id) : [...chosen, s.id])}>{s.name}</button>;
                })}</div>
              </fieldset>;
            })}
          </form>
        )}
      </FormSheet>

      <ConfirmAction
        open={Boolean(deleting)}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Remove ${deleting?.displayName}?`}
        description="This revokes their access to your organization's centers immediately."
        confirmLabel="Delete"
        loading={isDeleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
