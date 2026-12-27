"use client";

import * as React from "react";
import { useSessionTimeout } from "@/components/layout/useSessionTimeout";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { changePasswordInputSchema } from "@/core/schemas";
import { ActionButton } from "@/components/shared/ActionButton";
import { TextField } from "@/components/shared/TextField";

type ChangePasswordValues = z.infer<typeof changePasswordInputSchema>;

export default function ChangePasswordPage() {
  useSessionTimeout();
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordInputSchema),
    mode: "onBlur",
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  async function onSubmit(values: ChangePasswordValues) {
    setServerError(null);
    try {
      const res = await fetch("/api/v1/auth/change-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json?.error?.message || "Could not change password.";
        setServerError(msg);
        if (json?.error?.fieldErrors) {
          for (const [k, v] of Object.entries(json.error.fieldErrors)) {
            form.setError(k as keyof ChangePasswordValues, { message: String(v) });
          }
        }
        toast.error(msg);
        return;
      }
      toast.success("Password updated");
      router.push("/dashboard");
      router.refresh();
    } catch {
      setServerError("Network error. Please try again.");
      toast.error("Network error. Please try again.");
    }
  }

  return (
    <main className="min-h-dvh bg-background flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-[24px] border border-border bg-card p-6 sm:p-8 shadow-sm">
        <h1 className="text-[1.75rem] font-bold text-foreground">Change password</h1>
        <p className="mt-1 text-base text-muted-foreground">
          Choose a new password to keep your account secure. Other devices will be signed out.
        </p>

        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          {serverError && (
            <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-base text-destructive">
              {serverError}
            </div>
          )}
          <TextField
            id="currentPassword"
            type="password"
            label="Current password"
            required
            error={form.formState.errors.currentPassword?.message}
            {...form.register("currentPassword")}
          />
          <TextField
            id="newPassword"
            type="password"
            label="New password"
            hint="At least 8 characters"
            required
            error={form.formState.errors.newPassword?.message}
            {...form.register("newPassword")}
          />
          <TextField
            id="confirmPassword"
            type="password"
            label="Confirm new password"
            required
            error={form.formState.errors.confirmPassword?.message}
            {...form.register("confirmPassword")}
          />
          <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row">
            <ActionButton
              type="button"
              intent="neutral"
              fullWidth
              onClick={() => router.back()}
            >
              Cancel
            </ActionButton>
            <ActionButton
              type="submit"
              intent="edit"
              fullWidth
              loading={form.formState.isSubmitting}
            >
              Save changes
            </ActionButton>
          </div>
        </form>
      </section>
    </main>
  );
}
