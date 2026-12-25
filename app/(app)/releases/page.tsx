"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { releaseInputSchema } from "@/core/schemas";
import { APP_BUILD_REF, APP_VERSION } from "@/core/version";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { FormSheet } from "@/components/shared/FormSheet";
import { FieldWrapper, TextField } from "@/components/shared/TextField";
import { LoadingState } from "@/components/shared/StateBlocks";

type ReleaseValues = z.input<typeof releaseInputSchema>;

export default function ReleasesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);

  const query = useQuery({
    queryKey: ["releases"],
    queryFn: async () => {
      const res = await fetch("/api/v1/releases");
      const json = await res.json();
      return json.data as {
        currentVersion: string;
        buildRef: string;
        releases: Array<{
          id: string;
          version: string;
          buildRef: string;
          notes: string;
          state: string;
        }>;
      };
    },
  });

  const form = useForm<ReleaseValues>({
    resolver: zodResolver(releaseInputSchema),
    defaultValues: { version: "", buildRef: APP_BUILD_REF, notes: "", state: "draft" },
  });

  async function onSubmit(values: ReleaseValues) {
    const res = await fetch("/api/v1/releases", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || "Could not save release.");
      return;
    }
    toast.success("Release saved");
    form.reset();
    setOpen(false);
    await qc.invalidateQueries({ queryKey: ["releases"] });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Releases"
        subtitle={`Running build v${APP_VERSION} (${APP_BUILD_REF})`}
        action={
          <ActionButton intent="primary" onClick={() => setOpen(true)}>
            Prepare release
          </ActionButton>
        }
      />
      {query.isLoading && <LoadingState rows={2} />}
      {query.data && (
        <div className="grid gap-4 sm:grid-cols-2">
          {query.data.releases.map((r) => (
            <DataCard
              key={r.id}
              title={`v${r.version}`}
              meta={r.notes}
              highlight={`Build: ${r.buildRef}`}
              status={<StatusText tone={r.state === "published" ? "success" : "warning"}>{r.state}</StatusText>}
            />
          ))}
        </div>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="Prepare release notes"
        footer={
          <>
            <ActionButton intent="neutral" onClick={() => setOpen(false)}>
              Cancel
            </ActionButton>
            <ActionButton
              intent="primary"
              loading={form.formState.isSubmitting}
              onClick={form.handleSubmit(onSubmit)}
            >
              Save release
            </ActionButton>
          </>
        }
      >
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <TextField
            id="rel-version"
            label="Version"
            placeholder="1.0.1"
            required
            error={form.formState.errors.version?.message}
            {...form.register("version")}
          />
          <TextField
            id="rel-build"
            label="Build reference"
            error={form.formState.errors.buildRef?.message}
            {...form.register("buildRef")}
          />
          <FieldWrapper
            id="rel-notes"
            label="Notes"
            required
            error={form.formState.errors.notes?.message}
          >
            <textarea
              id="rel-notes"
              rows={4}
              className="w-full rounded-2xl border border-input bg-card p-4 text-base"
              {...form.register("notes")}
            />
          </FieldWrapper>
        </form>
      </FormSheet>
    </div>
  );
}
