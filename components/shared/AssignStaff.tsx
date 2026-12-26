"use client";

import { useListFilters } from "./useListFilters";
import { useState } from "react";
import { useWatch, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { delegationSchema } from "@/core/schemas";
import { ActionButton } from "./ActionButton";
import { FormSheet } from "./FormSheet";
import { ErrorState, LoadingState } from "./StateBlocks";

type Person = { id: string; name: string; login: string; actions: string[] };

export function AssignStaff({ type, id, title }: { type: "class" | "assessment"; id: string; title: string }) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["delegations", type, id], enabled: open, staleTime: 0,
    queryFn: async (): Promise<Person[]> => {
      const response = await fetch(`/api/v1/delegations?type=${type}&id=${id}`);
      if (!response.ok) throw new Error("Unable to load staff");
      return (await response.json()).data;
    },
  });
  const list = useListFilters(query.data, "staff", s => s.name + " " + s.login, {
    permissions: s => s.actions.length ? s.actions.filter(action => action !== "view") : ["Unassigned"],
  });
  return <>
    <ActionButton intent="neutral" onClick={() => setOpen(true)}>Assign staff</ActionButton>
    <FormSheet title="Assign staff" description={title} open={open} onOpenChange={setOpen}>
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}
      {query.data?.length === 0 && <p>No active staff in this center. Ask the owner to add staff.</p>}
      {list.controls}
      {list.items.map(person => <GrantRow key={person.id + person.actions.join()} person={person}
        targetType={type} targetId={id} refresh={() => query.refetch()} />)}
    </FormSheet>
  </>;
}

function GrantRow({ person, targetType, targetId, refresh }: {
  person: Person; targetType: "class" | "assessment"; targetId: string; refresh: () => Promise<unknown>;
}) {
  const form = useForm<z.infer<typeof delegationSchema>>({
    resolver: zodResolver(delegationSchema),
    defaultValues: { targetType, targetId, userId: person.id,
      attendance: person.actions.includes("attendance"), marks: person.actions.includes("enter_marks") },
  });
  const fields = useWatch({ control: form.control });
  const granting = fields.attendance || fields.marks;
  return <form className="space-y-3 border-b py-4" onSubmit={form.handleSubmit(async values => {
    try {
      const res = await fetch("/api/v1/delegations", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(values) });
      if (!res.ok) throw new Error();
      toast.success(granting ? "Staff assigned" : "Access removed");
      await refresh();
    } catch { toast.error("Could not update staff access."); }
  })}>
    <h3 className="font-semibold">{person.name} (@{person.login})</h3>
    <div className="flex flex-wrap gap-4">
      <label><input type="checkbox" {...form.register("attendance")} /> Attendance</label>
      {targetType === "assessment" && <label><input type="checkbox" {...form.register("marks")} /> Enter marks</label>}
    </div>
    <ActionButton type="submit" intent={granting ? "primary" : "destructive"}
      disabled={!form.formState.isDirty} loading={form.formState.isSubmitting}>
      {granting ? "Save access" : "Remove access"}
    </ActionButton>
  </form>;
}
