"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { CHRISTMAS_FEATURE_ACTIVE, useChristmasSnow } from "@/components/shared/christmas-animation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiFieldError, applyApiFieldErrors } from "@/lib/api-error";
import { z } from "zod";
import { FormLabel, FormError, inputErrorClass } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

import { TeacherHeading, TeacherStatus, teacherPanel } from "./TeacherUI";

interface ActiveSession {
  id: string;
  ip: string;
  userAgent: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").trim(),
  phone: z.string().optional().or(z.literal("")),
  githubUrl: z.string().url("Please enter a valid URL (e.g. https://github.com/...)").optional().or(z.literal("")),
  linkedinUrl: z.string().url("Please enter a valid URL (e.g. https://linkedin.com/in/...)").optional().or(z.literal("")),
});
type ProfileFormData = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z.string().min(10, "Password must be at least 10 characters long"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New passwords do not match",
    path: ["confirmPassword"],
  });
type PasswordFormData = z.infer<typeof passwordSchema>;

export function TeacherSettingsView() {
  const queryClient = useQueryClient();
  const { user, refetchUser } = useAuth();
  const snow = useChristmasSnow(false);

  // Profile Form
  const profileForm = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema) as unknown as Resolver<ProfileFormData>,
    defaultValues: {
      name: user?.name || "",
      phone: user?.phone || "",
      githubUrl: user?.socialLinks?.find((s) => s.platform.toLowerCase() === "github")?.url || "",
      linkedinUrl: user?.socialLinks?.find((s) => s.platform.toLowerCase() === "linkedin")?.url || "",
    },
  });

  React.useEffect(() => {
    if (user) {
      profileForm.reset({
        name: user.name || "",
        phone: user.phone || "",
        githubUrl: user.socialLinks?.find((s) => s.platform.toLowerCase() === "github")?.url || "",
        linkedinUrl: user.socialLinks?.find((s) => s.platform.toLowerCase() === "linkedin")?.url || "",
      });
    }
  }, [user, profileForm]);

  // Password Form
  const passwordForm = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema) as unknown as Resolver<PasswordFormData>,
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  // Fetch active sessions
  const { data: sessionData, isLoading: sessionsLoading, isError: sessionsError, refetch: refetchSessions } = useQuery({
    queryKey: ["active-sessions"],
    queryFn: async () => {
      const res = await fetch("/api/v1/account/sessions");
      if (!res.ok) throw new Error("Failed to load sessions");
      return res.json();
    },
  });

  const activeSessions: ActiveSession[] = sessionData?.data || [];

  // Update profile mutation
  const updateProfileMutation = useMutation({
    mutationFn: async (data: ProfileFormData) => {
      const socialLinks: Array<{ platform: string; url: string }> = [];
      if (data.githubUrl) socialLinks.push({ platform: "GitHub", url: data.githubUrl });
      if (data.linkedinUrl) socialLinks.push({ platform: "LinkedIn", url: data.linkedinUrl });

      const res = await fetch("/api/v1/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          phone: data.phone || undefined,
          socialLinks,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to update profile", json.error?.fields);
      }
      return json.data;
    },
    onSuccess: async () => {
      await refetchUser();
      toast.success("Profile updated.");
    },
    onError: (err: ApiFieldError) => {
      applyApiFieldErrors(err, profileForm.setError);
      toast.error(err.message || "Failed to update profile");
    },
  });

  // Change password mutation
  const changePasswordMutation = useMutation({
    mutationFn: async (data: PasswordFormData) => {
      const res = await fetch("/api/v1/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new ApiFieldError(json.error?.message || "Failed to change password", json.error?.fields);
      }
      return json.data;
    },
    onSuccess: () => {
      passwordForm.reset();
      toast.success("Password changed successfully!");
    },
    onError: (err: ApiFieldError) => {
      applyApiFieldErrors(err, passwordForm.setError);
      toast.error(err.message || "Failed to change password");
    },
  });

  const signOutOtherDevices = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/v1/account/sessions", { method: "POST" });
      if (!response.ok) throw new Error("Couldn’t sign out other devices.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["active-sessions"] });
      toast.success("Signed out of other devices.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <TeacherHeading title="My profile" />
      <section className={teacherPanel}>
        <h2 className="text-lg font-bold break-words">{user?.name}</h2>
        <p className="mt-0.5 text-sm break-words text-muted-foreground">{[user?.username ? `@${user.username}` : null, user?.email].filter(Boolean).join(" · ")}</p>
      </section>

      {/* Personal Information Card */}
      <div className="bg-background border rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="pb-3 border-b border-border">
          <h3 className="font-bold text-base text-foreground">Account details</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Update your display name and contact details.</p>
        </div>

        <form onSubmit={profileForm.handleSubmit((data) => updateProfileMutation.mutate(data))} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FormLabel label="Full Name" required />
              <Input
                placeholder="e.g. Samantha Perera"
                {...profileForm.register("name")}
                className={inputErrorClass(profileForm.formState.errors.name)}
              />
              <FormError message={profileForm.formState.errors.name?.message} />
            </div>
            <div>
              <FormLabel label="Phone Number" optional />
              <Input
                placeholder="e.g. 077 123 4567"
                {...profileForm.register("phone")}
                className={inputErrorClass(profileForm.formState.errors.phone)}
              />
              <FormError message={profileForm.formState.errors.phone?.message} />
            </div>
            <div>
              <FormLabel label="GitHub Profile" optional />
              <Input
                placeholder="e.g. https://github.com/samanthap"
                {...profileForm.register("githubUrl")}
                className={inputErrorClass(profileForm.formState.errors.githubUrl)}
              />
              <FormError message={profileForm.formState.errors.githubUrl?.message} />
            </div>
            <div>
              <FormLabel label="LinkedIn Profile" optional />
              <Input
                placeholder="e.g. https://linkedin.com/in/samanthap"
                {...profileForm.register("linkedinUrl")}
                className={inputErrorClass(profileForm.formState.errors.linkedinUrl)}
              />
              <FormError message={profileForm.formState.errors.linkedinUrl?.message} />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              disabled={updateProfileMutation.isPending}
              className="rounded-full h-11 px-6 font-bold"
            >
              {updateProfileMutation.isPending ? "Saving..." : "Save profile"}
            </Button>
          </div>
        </form>
      </div>

      {/* Password & Security Card */}
      <div className="bg-background border rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="pb-3 border-b border-border">
          <h3 className="font-bold text-base text-foreground">Change password</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Use at least 10 characters.</p>
        </div>

        <form onSubmit={passwordForm.handleSubmit((data) => changePasswordMutation.mutate(data))} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <FormLabel label="Current Password" required />
              <Input
                type="password"
                placeholder="Enter current password..."
                {...passwordForm.register("currentPassword")}
                className={inputErrorClass(passwordForm.formState.errors.currentPassword)}
              />
              <FormError message={passwordForm.formState.errors.currentPassword?.message} />
            </div>
            <div>
              <FormLabel label="New Password" required />
              <Input
                type="password"
                placeholder="Min 10 characters..."
                {...passwordForm.register("newPassword")}
                className={inputErrorClass(passwordForm.formState.errors.newPassword)}
              />
              <FormError message={passwordForm.formState.errors.newPassword?.message} />
            </div>
            <div>
              <FormLabel label="Confirm Password" required />
              <Input
                type="password"
                placeholder="Repeat new password..."
                {...passwordForm.register("confirmPassword")}
                className={inputErrorClass(passwordForm.formState.errors.confirmPassword)}
              />
              <FormError message={passwordForm.formState.errors.confirmPassword?.message} />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              disabled={changePasswordMutation.isPending}
              className="rounded-full h-11 px-6 font-bold"
            >
              {changePasswordMutation.isPending ? "Updating..." : "Save password"}
            </Button>
          </div>
        </form>
      </div>

      <details className={teacherPanel}>
        <summary className="cursor-pointer py-1 font-semibold">Signed-in devices</summary>
        {sessionsLoading ? <p className="mt-2 text-sm text-muted-foreground">Loading devices…</p> : sessionsError ? (
          <TeacherStatus retry={() => void refetchSessions()}>Couldn’t load devices.</TeacherStatus>
        ) : activeSessions.length ? (
          <ul className="mt-2 divide-y">
            {activeSessions.map((device) => {
              const mobile = device.userAgent.toLowerCase().includes("mobile");
              return (
                <li key={device.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <span>{mobile ? "Phone or tablet" : "Computer or browser"}</span>
                  {device.isCurrent && <span className="text-xs font-semibold text-primary">This device</span>}
                </li>
              );
            })}
          </ul>
        ) : <p className="mt-2 text-sm text-muted-foreground">No devices to show.</p>}
        {activeSessions.some((device) => !device.isCurrent) && (
          <div className="mt-3">
            <Button variant="destructive" size="sm" disabled={signOutOtherDevices.isPending} onClick={() => signOutOtherDevices.mutate()}>
              {signOutOtherDevices.isPending ? "Signing out…" : "Sign out other devices"}
            </Button>
          </div>
        )}
      </details>
      {CHRISTMAS_FEATURE_ACTIVE && (
        <label className={`${teacherPanel} flex cursor-pointer items-center justify-between gap-4`}>
          <span className="font-semibold">Snow effect</span>
          <input type="checkbox" checked={snow.enabled} disabled={!snow.hydrated} onChange={(event) => snow.setEnabled(event.target.checked)} className="size-5 accent-primary" />
        </label>
      )}
    </div>
  );
}
