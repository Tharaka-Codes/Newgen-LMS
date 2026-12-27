"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { loginInputSchema } from "@/core/schemas";
import { APP_NAME, APP_VERSION } from "@/core/version";
import { ActionButton } from "@/components/shared/ActionButton";
import { TextField } from "@/components/shared/TextField";

type LoginFormValues = z.infer<typeof loginInputSchema>;

function TimeoutNotice() {
  const params = useSearchParams();
  return params.get("reason") === "timeout" ? (
    <p role="alert" className="rounded-2xl border bg-primary-soft p-4 font-medium">
      Your session timed out. Please sign in again.
    </p>
  ) : null;
}

export default function LoginPage() {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginInputSchema),
    mode: "onBlur",
    defaultValues: { login: "", password: "" },
  });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json?.error?.message || "Invalid login or password.";
        setServerError(msg);
        toast.error(msg);
        return;
      }
      toast.success("Signed in");
      router.replace(json?.data?.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      const msg = "Could not connect. Please try again.";
      setServerError(msg);
      toast.error(msg);
    }
  }

  return (
    <main className="min-h-dvh bg-background flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid gap-6 lg:grid-cols-2 items-center">
        <div className="hidden lg:flex flex-col items-center text-center p-6">
          <div className="relative w-72 h-72 mb-4">
            <Image
              src="/images/lms/login-student.png"
              alt="Friendly student waving with a notebook"
              fill
              priority
              sizes="288px"
              className="object-contain illustration-blend"
            />
          </div>
          <h2 className="text-[1.75rem] font-bold text-foreground">{APP_NAME}</h2>
          <p className="mt-2 max-w-sm text-base text-muted-foreground">
            Simple daily workspace for classes, attendance, tests, and student progress.
          </p>
        </div>

        <section className="rounded-[24px] border border-border bg-card p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left mb-6">
            <div className="relative w-28 h-28 mb-2 lg:hidden">
              <Image
                src="/images/lms/login-student.png"
                alt="Friendly student waving"
                fill
                priority
                sizes="112px"
                className="object-contain illustration-blend"
              />
            </div>
            <p className="text-base font-semibold text-primary">{APP_NAME}</p>
            <h1 className="mt-1 text-[1.75rem] font-bold text-foreground sm:text-[2rem]">
              Sign in
            </h1>
            <p className="mt-1 text-base text-muted-foreground">
              Enter your login ID and password to continue.
            </p>
          </div>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <React.Suspense fallback={null}><TimeoutNotice /></React.Suspense>
            {serverError && (
              <div
                role="alert"
                className="rounded-2xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-base text-destructive"
              >
                {serverError}
              </div>
            )}

            <TextField
              id="login"
              label="Login ID"
              autoComplete="username"
              placeholder="e.g. teacher.a"
              required
              error={form.formState.errors.login?.message}
              {...form.register("login")}
            />

            <TextField
              id="password"
              type="password"
              label="Password"
              autoComplete="current-password"
              required
              error={form.formState.errors.password?.message}
              {...form.register("password")}
            />

            <ActionButton
              type="submit"
              intent="primary"
              fullWidth
              loading={form.formState.isSubmitting}
              className="mt-2"
            >
              Sign in
            </ActionButton>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-base">
            <Link href="/activate" className="font-medium text-primary hover:underline">
              Have a setup code?
            </Link>
            <Link href="/recover" className="font-medium text-muted-foreground hover:text-foreground">
              Forgot password?
            </Link>
          </div>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Version {APP_VERSION}
          </p>
        </section>
      </div>
    </main>
  );
}
