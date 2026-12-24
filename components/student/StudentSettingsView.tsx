"use client";

import * as React from "react";
import Image from "next/image";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CHRISTMAS_FEATURE_ACTIVE, useChristmasSnow } from "@/components/shared/christmas-animation";
import { StudentPageTitle, StudentStatus, studentButton, studentInput, studentPanel } from "./StudentUI";
import { useStudentHome } from "./student-queries";

interface ActiveSession {
  id: string;
  ip: string;
  userAgent: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export function StudentSettingsView() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const snow = useChristmasSnow(false);

  // Password state
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");

  const profile = useStudentHome().data?.student;

  // Change password mutation
  const passwordMutation = useMutation({
    mutationFn: async () => {
      if (newPassword !== confirmPassword) {
        throw new Error("New passwords don’t match.");
      }
      if (newPassword.length < 10) {
        throw new Error("Password must be at least 10 characters");
      }
      const res = await fetch("/api/v1/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || "Couldn’t change your password.");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Password changed.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      void queryClient.invalidateQueries({ queryKey: ["student-active-sessions", user?.id] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  // Active sessions query
  const { data: sessionsData, isPending: sessionsPending, isError: sessionsError, refetch: refetchSessions } = useQuery<{
    data: ActiveSession[];
  }>({
    queryKey: ["student-active-sessions", user?.id],
    queryFn: async () => {
      const res = await fetch("/api/v1/account/sessions");
      if (!res.ok) throw new Error("Failed to load sessions");
      return res.json();
    },
  });

  const sessions = sessionsData?.data || [];

  const terminateOtherSessionsMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/account/sessions", {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed to log out other devices");
      return res.json();
    },
    onSuccess: () => {
      toast.success("Signed out of other devices.");
      queryClient.invalidateQueries({ queryKey: ["student-active-sessions", user?.id] });
    },
    onError: () => {
      toast.error("Couldn’t sign out other devices. Try again.");
    },
  });

  const profileFields = [
    ["Username", user?.username],
    ["Grade", profile?.grade],
    ["Student ID", profile?.admissionNo],
    ["Email", user?.email],
    ["Phone", user?.phone],
  ];
  const passwordFields = [
    { label: "Current password", value: currentPassword, setValue: setCurrentPassword, autoComplete: "current-password" },
    { label: "New password", value: newPassword, setValue: setNewPassword, autoComplete: "new-password", minLength: 10 },
    { label: "Repeat new password", value: confirmPassword, setValue: setConfirmPassword, autoComplete: "new-password" },
  ];

  return (
    <>
      <StudentPageTitle>My profile</StudentPageTitle>
      <div className="grid items-start gap-4 md:grid-cols-2 sm:gap-5">
        <section className={studentPanel}>
          <div className="flex items-center gap-3">
            {user?.avatarUrl && (
              <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-secondary">
                <Image src={user.avatarUrl} alt="" width={56} height={56} className="size-full object-cover" />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-lg font-bold break-words">{user?.name || "Student"}</h2>
              {user?.centerName && <p className="text-sm break-words text-muted-foreground">{user.centerName}</p>}
            </div>
          </div>
          <dl className="mt-4 divide-y">
            {profileFields.map(([label, value]) => value && (
              <div key={label} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 py-2.5 text-sm">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={studentPanel} id="change-password">
          <h2 className="mb-4 font-semibold">Change password</h2>
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            passwordMutation.mutate();
          }}>
            {passwordFields.map(({ label, value, setValue, autoComplete, minLength }) => (
              <div key={label}>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{label}</span>
                  <input type="password" autoComplete={autoComplete} value={value} minLength={minLength} aria-describedby={minLength ? "password-length" : undefined} onChange={(event) => setValue(event.target.value)} required className={studentInput} />
                </label>
                {minLength && <p id="password-length" className="mt-1 text-xs text-muted-foreground">Use at least {minLength} characters.</p>}
              </div>
            ))}
            <button type="submit" disabled={passwordMutation.isPending} className={studentButton}>
              {passwordMutation.isPending ? "Saving…" : "Save password"}
            </button>
          </form>
        </section>

        <details className={studentPanel}>
          <summary className="cursor-pointer py-2 font-semibold">Signed-in devices</summary>
          {sessionsPending ? <StudentStatus text="Loading devices…" /> : sessionsError ? (
            <StudentStatus text="Couldn’t load devices." retry={() => void refetchSessions()} />
          ) : sessions.length ? (
            <>
              <ul className="divide-y">
                {sessions.map((device) => {
                  const mobile = device.userAgent.toLowerCase().includes("mobile");
                  return (
                    <li key={device.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span>{mobile ? "Phone or tablet" : "Computer or browser"}</span>
                      {device.isCurrent && <span className="text-xs font-semibold text-primary">This device</span>}
                    </li>
                  );
                })}
              </ul>
              {sessions.some((device) => !device.isCurrent) && (
                <button type="button" onClick={() => terminateOtherSessionsMutation.mutate()} disabled={terminateOtherSessionsMutation.isPending} className="min-h-11 rounded-xl px-2 text-sm font-semibold text-destructive hover:bg-muted disabled:opacity-50">
                  {terminateOtherSessionsMutation.isPending ? "Signing out…" : "Sign out other devices"}
                </button>
              )}
            </>
          ) : <StudentStatus text="No devices to show." />}
        </details>

        {CHRISTMAS_FEATURE_ACTIVE && (
          <label className={`${studentPanel} flex min-h-12 cursor-pointer items-center justify-between gap-4`}>
            <span className="font-semibold">Snow effect</span>
            <input type="checkbox" checked={snow.enabled} disabled={!snow.hydrated} onChange={(event) => snow.setEnabled(event.target.checked)} className="size-5 accent-primary" />
          </label>
        )}
      </div>
    </>
  );
}
