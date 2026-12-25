"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { activateInputSchema } from "@/core/schemas";
import { ActionButton } from "@/components/shared/ActionButton";
import { TextField } from "@/components/shared/TextField";

type ActivateValues = z.infer<typeof activateInputSchema>;

export default function ActivatePage() {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const form = useForm<ActivateValues>({
    resolver: zodResolver(activateInputSchema),
    mode: "onBlur",
    defaultValues: { login: "", setupCode: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: ActivateValues) {
    setServerError(null);
    try {
      const res = await fetch("/api/v1/auth/activate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json?.error?.message || "Invalid or expired setup code.";
        setServerError(msg);
        toast.error(msg);
        return;
      }
      toast.success("Account activated");
      router.push(json?.data?.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setServerError("Network error. Please try again.");
      toast.error("Network error. Please try again.");
    }
  }

  return (
    <main className="min-h-dvh bg-background flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-[24px] border border-border bg-card p-6 sm:p-8 shadow-sm">
        <h1 className="text-[1.75rem] font-bold text-foreground">Activate account</h1>
        <p className="mt-1 text-base text-muted-foreground">
          Enter the one-time setup code from your administrator and choose a password.
        </p>

        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          {serverError && (
            <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-base text-destructive">
              {serverError}
            </div>
          )}
          <TextField
            id="login"
            label="Login ID"
            required
            error={form.formState.errors.login?.message}
            {...form.register("login")}
          />
          <TextField
            id="setupCode"
            label="Setup code"
            placeholder="XXXX-XXXX-XXXX"
            required
            error={form.formState.errors.setupCode?.message}
            {...form.register("setupCode")}
          />
          <TextField
            id="password"
            type="password"
            label="New password"
            hint="At least 8 characters"
            required
            error={form.formState.errors.password?.message}
            {...form.register("password")}
          />
          <TextField
            id="confirmPassword"
            type="password"
            label="Confirm password"
            required
            error={form.formState.errors.confirmPassword?.message}
            {...form.register("confirmPassword")}
          />
          <ActionButton
            type="submit"
            intent="primary"
            fullWidth
            loading={form.formState.isSubmitting}
          >
            Activate and sign in
          </ActionButton>
        </form>

        <div className="mt-6 border-t border-border pt-4 text-center">
          <Link href="/login" className="text-base font-medium text-muted-foreground hover:text-foreground">
            Back to sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
