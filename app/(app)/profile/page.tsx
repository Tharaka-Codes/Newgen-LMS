"use client";

import { useListFilters } from "@/components/shared/useListFilters";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { profileUpdateInputSchema } from "@/core/schemas";
import { formatLocalDate, formatLocalTime } from "@/lib/format";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { TextField } from "@/components/shared/TextField";
import { LoadingState } from "@/components/shared/StateBlocks";

type ProfileValues = z.infer<typeof profileUpdateInputSchema>;

export default function ProfilePage() {
  const qc = useQueryClient();

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/v1/auth/me");
      const json = await res.json();
      return json.data as {
        displayName: string;
        login: string;
        email: string;
        phone: string;
        activeRole: string;
      };
    },
  });

  const sessionsQuery = useQuery({
    queryKey: ["sessions"],
    queryFn: async () => {
      const res = await fetch("/api/v1/auth/sessions");
      const json = await res.json();
      return (json.data?.sessions ?? []) as Array<{
        id: string;
        deviceLabel: string;
        lastSeenAt: string;
        isCurrent: boolean;
      }>;
    },
  });

  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileUpdateInputSchema),
    defaultValues: { displayName: "", email: "", phone: "" },
  });

  React.useEffect(() => {
    if (meQuery.data) {
      form.reset({
        displayName: meQuery.data.displayName,
        email: meQuery.data.email || "",
        phone: meQuery.data.phone || "",
      });
    }
  }, [meQuery.data, form]);

  async function onSubmit(values: ProfileValues) {
    const res = await fetch("/api/v1/profile", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    if (!res.ok) {
      toast.error("Could not update profile.");
      return;
    }
    toast.success("Profile updated");
    await qc.invalidateQueries({ queryKey: ["me"] });
  }

  async function revokeSession(id: string) {
    const res = await fetch(`/api/v1/auth/sessions/${id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Could not revoke device.");
      return;
    }
    toast.success("Device signed out");
    await qc.invalidateQueries({ queryKey: ["sessions"] });
  }

  async function signOutOthers() {
    const res = await fetch("/api/v1/auth/sessions", { method: "DELETE" });
    if (!res.ok) {
      toast.error("Could not sign out other devices.");
      return;
    }
    toast.success("Other devices signed out");
    await qc.invalidateQueries({ queryKey: ["sessions"] });
  }

  const list = useListFilters(sessionsQuery.data, "devices", s => s.deviceLabel + " " + s.lastSeenAt, {
    devices: s => s.isCurrent ? "This device" : "Other devices",
  });

  if (meQuery.isLoading) return <LoadingState rows={2} />;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        subtitle={meQuery.data?.login}
        action={
          <ActionButton intent="edit" asChild>
            <Link href="/change-password">Change password</Link>
          </ActionButton>
        }
      />

      <section className="max-w-xl rounded-[20px] border border-border bg-card p-6">
        <h2 className="mb-4 text-[1.25rem] font-semibold">Personal details</h2>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <TextField
            id="profile-name"
            label="Full name"
            required
            error={form.formState.errors.displayName?.message}
            {...form.register("displayName")}
          />
          <TextField
            id="profile-email"
            type="email"
            label="Email"
            error={form.formState.errors.email?.message}
            {...form.register("email")}
          />
          <TextField
            id="profile-phone"
            label="Phone"
            error={form.formState.errors.phone?.message}
            {...form.register("phone")}
          />
          <ActionButton
            type="submit"
            intent="edit"
            loading={form.formState.isSubmitting}
          >
            Save changes
          </ActionButton>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[1.25rem] font-semibold">Active devices</h2>
          <ActionButton intent="destructive" onClick={signOutOthers}>
            Sign out other devices
          </ActionButton>
        </div>
        {list.controls}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.items.map((s) => (
            <DataCard
              key={s.id}
              title={s.deviceLabel}
              meta={`Last active ${formatLocalDate(s.lastSeenAt)} at ${formatLocalTime(s.lastSeenAt)}`}
              status={
                s.isCurrent ? <StatusText tone="success">This device</StatusText> : undefined
              }
              actions={
                !s.isCurrent ? (
                  <ActionButton intent="destructive" onClick={() => revokeSession(s.id)}>
                    Sign out device
                  </ActionButton>
                ) : undefined
              }
            />
          ))}
        </div>
      </section>
    </div>
  );
}
