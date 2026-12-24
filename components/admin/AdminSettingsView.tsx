"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAuth, SessionUser } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AdminSectionHeader, AdminStatusPill, AdminSurface } from "./AdminUI";
import { TeacherHeading } from "@/components/teacher/TeacherUI";
import { CHRISTMAS_FEATURE_ACTIVE, useChristmasSnow } from "@/components/shared/christmas-animation";

interface ActiveSession {
  id: string;
  ip: string;
  userAgent: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

function AdminProfileForm({
  user,
  onUpdated,
}: {
  user: SessionUser | null;
  onUpdated: () => Promise<void>;
}) {
  const [name, setName] = React.useState(user?.name || "");
  const [phone, setPhone] = React.useState(user?.phone || "");

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone: phone || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to update profile");
      return json.data;
    },
    onSuccess: async () => {
      await onUpdated();
      toast.success("Profile updated");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <AdminSurface className="p-6 space-y-4">
      <AdminSectionHeader title="Profile details" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold block mb-1">Full Name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-10 rounded-xl" />
        </div>
        <div>
          <label className="font-semibold block mb-1">Phone</label>
          <Input placeholder="+94 77..." value={phone} onChange={(e) => setPhone(e.target.value)} className="h-10 rounded-xl" />
        </div>
      </div>
      <div className="flex justify-end">
        <Button onClick={() => updateProfileMutation.mutate()} disabled={updateProfileMutation.isPending || !name} className="rounded-full h-10 px-5 text-xs font-bold">
          {updateProfileMutation.isPending ? "Saving..." : "Save Profile"}
        </Button>
      </div>
    </AdminSurface>
  );
}

export function AdminSettingsView() {
  const snow = useChristmasSnow(false);
  const queryClient = useQueryClient();
  const { user, refetchUser } = useAuth();

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");

  const { data: sessionData, isLoading: sessionsLoading } = useQuery({
    queryKey: ["active-sessions"],
    queryFn: async () => {
      const res = await fetch("/api/v1/account/sessions");
      if (!res.ok) throw new Error("Failed to load sessions");
      return res.json();
    },
  });

  const activeSessions: ActiveSession[] = sessionData?.data || [];

  const changePasswordMutation = useMutation({
    mutationFn: async () => {
      if (newPassword.length < 10) throw new Error("Password must be at least 10 characters");
      if (newPassword !== confirmPassword) throw new Error("Passwords do not match");
      const res = await fetch("/api/v1/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to update password");
      return json.data;
    },
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password changed");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const revokeOthersMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/account/sessions", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to revoke sessions");
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["active-sessions"] });
      toast.success("Signed out other devices");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <TeacherHeading title="My profile" />
      <AdminProfileForm key={user?.id || "unloaded"} user={user} onUpdated={refetchUser} />

      <AdminSurface className="p-6 space-y-4">
        <AdminSectionHeader title="Change password" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          <div>
            <label className="font-semibold block mb-1">Current</label>
            <Input type="password" aria-label="Current password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="h-10 rounded-xl" />
          </div>
          <div>
            <label className="font-semibold block mb-1">New (10+ chars)</label>
            <Input type="password" aria-label="New password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="h-10 rounded-xl" />
          </div>
          <div>
            <label className="font-semibold block mb-1">Confirm</label>
            <Input type="password" aria-label="Repeat new password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="h-10 rounded-xl" />
          </div>
        </div>
        <div className="flex justify-end">
          <Button
            onClick={() => changePasswordMutation.mutate()}
            disabled={changePasswordMutation.isPending || !currentPassword || !newPassword || !confirmPassword}
            className="rounded-full h-10 px-5 text-xs font-bold"
          >
            {changePasswordMutation.isPending ? "Updating..." : "Save password"}
          </Button>
        </div>
      </AdminSurface>

      <AdminSurface className="p-6 space-y-4">
        <AdminSectionHeader
          title="Signed-in devices"
          action={
            <Button
              variant="destructive"
              size="sm"
              className="rounded-full h-9 text-xs"
              onClick={() => revokeOthersMutation.mutate()}
              disabled={revokeOthersMutation.isPending || activeSessions.length <= 1}
            >
              Sign out other devices
            </Button>
          }
        />
        <div className="space-y-2.5 text-xs">
          {sessionsLoading ? (
            <p className="text-muted-foreground">Loading sessions…</p>
          ) : activeSessions.length === 0 ? (
            <p className="text-muted-foreground">No active sessions.</p>
          ) : (
            activeSessions.map((s) => {
              const isMobile = s.userAgent.toLowerCase().includes("mobile");
              return (
                <div key={s.id} className="flex items-center justify-between px-4 py-3 rounded-2xl bg-card border border-border">
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span>{isMobile ? "Phone or tablet" : "Computer or browser"}</span>
                      {s.isCurrent && <AdminStatusPill label="This device" />}
                    </div>
                    <span className="text-[11px] text-muted-foreground font-mono">
                      {s.ip} • {new Date(s.lastActiveAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </AdminSurface>

      {CHRISTMAS_FEATURE_ACTIVE && (
        <label className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 text-sm font-semibold">
          Snow effect
          <input type="checkbox" className="size-5 accent-primary" checked={snow.enabled} disabled={!snow.hydrated} onChange={(event) => snow.setEnabled(event.target.checked)} />
        </label>
      )}
    </div>
  );
}
