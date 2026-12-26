"use client";

import { useListFilters } from "@/components/shared/useListFilters";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { createOrganizationSchema } from "@/core/schemas";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { FormSheet } from "@/components/shared/FormSheet";
import { TextField } from "@/components/shared/TextField";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StateBlocks";

type OrgFormValues = z.input<typeof createOrganizationSchema>;

interface OrgRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  centerCount: number;
  ownerName: string;
  ownerLogin: string;
  ownerStatus: string;
}

export default function OrganizationsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [issuedCode, setIssuedCode] = React.useState<{
    ownerLogin: string;
    setupCode: string;
  } | null>(null);

  const query = useQuery({
    queryKey: ["organizations"],
    queryFn: async () => {
      const res = await fetch("/api/v1/organizations");
      if (!res.ok) throw new Error("Failed to load organizations");
      const json = await res.json();
      return json.data.organizations as OrgRow[];
    },
  });

  const form = useForm<OrgFormValues>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: {
      organizationName: "",
      mainCenterName: "",
      timezone: "Asia/Colombo",
      ownerName: "",
      ownerLogin: "",
      ownerEmail: "",
      ownerPhone: "",
    },
  });

  async function onSubmit(values: OrgFormValues) {
    try {
      const res = await fetch("/api/v1/organizations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Could not create organization.");
        return;
      }
      setIssuedCode({
        ownerLogin: json.data.ownerLogin,
        setupCode: json.data.setupCode,
      });
      toast.success("Organization created");
      form.reset();
      await qc.invalidateQueries({ queryKey: ["organizations"] });
    } catch {
      toast.error("Network error. Try again.");
    }
  }

  const list = useListFilters(query.data, "organizations", s => s.name + " " + s.slug + " " + s.ownerName + " " + s.ownerLogin, {
    statuses: s => s.status, "owner statuses": s => s.ownerStatus,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organizations"
        subtitle="Platform administration"
        action={
          <ActionButton
            intent="primary"
            onClick={() => {
              setIssuedCode(null);
              setOpen(true);
            }}
          >
            Add organization
          </ActionButton>
        }
      />
      {list.controls}

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => query.refetch()} />}

      {query.data && query.data.length === 0 && (
        <EmptyState
          title="No organizations yet"
          description="Create an organization, its main center, and its first owner in one step."
          action={
            <ActionButton intent="primary" onClick={() => setOpen(true)}>
              Add organization
            </ActionButton>
          }
        />
      )}

      {query.data && list.items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.items.map((org) => (
            <DataCard
              key={org.id}
              title={org.name}
              meta={`Owner: ${org.ownerName} (${org.ownerLogin})`}
              highlight={`${org.centerCount} center${org.centerCount === 1 ? "" : "s"}`}
              status={
                <StatusText tone={org.status === "active" ? "success" : "danger"}>
                  {org.status}
                </StatusText>
              }
            />
          ))}
        </div>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={issuedCode ? "Owner setup code" : "New organization"}
        description={
          issuedCode
            ? "Copy this one-time code now. It will not be shown again."
            : "Creates the organization, main center, and first owner together."
        }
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
                intent="primary"
                loading={form.formState.isSubmitting}
                onClick={form.handleSubmit(onSubmit)}
              >
                Create organization
              </ActionButton>
            </>
          )
        }
      >
        {issuedCode ? (
          <div className="space-y-4 rounded-[20px] border border-primary/30 bg-primary-soft p-5">
            <p className="text-base text-foreground">
              Give these details to the owner to activate their account at <strong>/activate</strong>.
            </p>
            <div>
              <p className="text-sm text-muted-foreground">Owner login ID</p>
              <p className="text-lg font-bold text-foreground">{issuedCode.ownerLogin}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">One-time setup code</p>
              <p className="font-mono text-2xl font-bold tracking-wider text-primary">
                {issuedCode.setupCode}
              </p>
            </div>
            <ActionButton
              intent="neutral"
              onClick={() => {
                navigator.clipboard?.writeText(issuedCode.setupCode);
                toast.success("Setup code copied");
              }}
            >
              Copy setup code
            </ActionButton>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <TextField
              id="organizationName"
              label="Organization name"
              required
              error={form.formState.errors.organizationName?.message}
              {...form.register("organizationName")}
            />
            <TextField
              id="mainCenterName"
              label="Main center name"
              required
              error={form.formState.errors.mainCenterName?.message}
              {...form.register("mainCenterName")}
            />
            <TextField
              id="timezone"
              label="Timezone"
              error={form.formState.errors.timezone?.message}
              {...form.register("timezone")}
            />
            <TextField
              id="ownerName"
              label="Owner full name"
              required
              error={form.formState.errors.ownerName?.message}
              {...form.register("ownerName")}
            />
            <TextField
              id="ownerLogin"
              label="Owner login ID"
              required
              error={form.formState.errors.ownerLogin?.message}
              {...form.register("ownerLogin")}
            />
            <TextField
              id="ownerEmail"
              type="email"
              label="Owner email"
              error={form.formState.errors.ownerEmail?.message}
              {...form.register("ownerEmail")}
            />
          </form>
        )}
      </FormSheet>
    </div>
  );
}
