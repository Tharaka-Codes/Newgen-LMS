"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { AdminToolbar } from "@/components/admin/AdminUI";
import {
  TeacherHeading,
  teacherAction,
  teacherActionDelete,
  teacherActionNeutral,
  teacherCard,
  teacherCardFooter,
  teacherSuccess,
} from "@/components/teacher/TeacherUI";

interface CenterData {
  _id: string;
  name: string;
  address?: string;
  phone?: string;
  timezone: string;
  createdAt?: string;
}

export default function CentersPage() {
  const queryClient = useQueryClient();
  const { user, hasPermission, refetchUser, switchCenter, isSwitchingCenter } = useAuth();

  const canCreate = user?.role === "super_admin" || user?.role === "admin" || hasPermission("centers.create");
  const canUpdate = user?.role === "super_admin" || user?.role === "admin" || hasPermission("centers.update");
  const canDelete = user?.role === "super_admin" || user?.role === "admin" || hasPermission("centers.delete");

  const [search, setSearch] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editingCenter, setEditingCenter] = React.useState<CenterData | null>(null);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);

  const [name, setName] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [timezone, setTimezone] = React.useState("Asia/Colombo");

  const { data: centersResponse, isLoading } = useQuery<{ data: CenterData[] }>({
    queryKey: ["centers-list"],
    queryFn: async () => {
      const res = await fetch("/api/v1/centers");
      if (!res.ok) throw new Error("Failed to load centers");
      return res.json();
    },
  });

  const centers = centersResponse?.data || [];
  const filteredCenters = centers.filter(
    (c) =>
      !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.address || "").toLowerCase().includes(search.toLowerCase())
  );

  const resetForm = () => {
    setName("");
    setAddress("");
    setPhone("");
    setTimezone("Asia/Colombo");
  };

  const openEdit = (center: CenterData) => {
    setEditingCenter(center);
    setName(center.name);
    setAddress(center.address || "");
    setPhone(center.phone || "");
    setTimezone(center.timezone || "Asia/Colombo");
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/centers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, address, phone, timezone }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to create center");
      return json;
    },
    onSuccess: async () => {
      toast.success("Center added");
      setCreateOpen(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["centers-list"] });
      queryClient.invalidateQueries({ queryKey: ["centers"] });
      await refetchUser();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingCenter) return;
      const res = await fetch("/api/v1/centers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingCenter._id, name, address, phone, timezone }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to update center");
      return json;
    },
    onSuccess: async () => {
      toast.success("Center updated");
      setEditingCenter(null);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["centers-list"] });
      queryClient.invalidateQueries({ queryKey: ["centers"] });
      await refetchUser();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/centers?id=${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to delete center");
      return json;
    },
    onSuccess: async () => {
      toast.success("Center deleted");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["centers-list"] });
      queryClient.invalidateQueries({ queryKey: ["centers"] });
      await refetchUser();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Skeleton className="h-36 rounded-[24px]" />
          <Skeleton className="h-36 rounded-[24px]" />
          <Skeleton className="h-36 rounded-[24px]" />
        </div>
        <Skeleton className="h-80 rounded-[24px]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <TeacherHeading
        title="Centers"
        action={
          canCreate && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setCreateOpen(true);
              }}
              className={teacherSuccess}
            >
              <Plus aria-hidden="true" className="size-4" />
              <span>Add center</span>
            </button>
          )
        }
      />

      <AdminToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Find a center"
      />

      {filteredCenters.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {filteredCenters.map((center) => {
            const isCurrent = center._id === user?.centerId;
            return (
              <li key={center._id} className={teacherCard}>
                <div>
                  <h2 className="text-base font-bold break-words">{center.name}</h2>
                  {isCurrent && <p className="mt-1 text-xs font-semibold text-primary">Current center</p>}
                  <p className="mt-1 text-sm break-words text-muted-foreground">
                    {[center.address, center.phone, center.timezone].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className={teacherCardFooter}>
                  {!isCurrent && (
                    <button
                      type="button"
                      disabled={isSwitchingCenter}
                      onClick={() => void switchCenter(center._id, center.name)}
                      className={teacherActionNeutral}
                    >
                      Switch to center
                    </button>
                  )}
                  {canUpdate && (
                    <button type="button" onClick={() => openEdit(center)} className={teacherAction}>
                      Edit
                    </button>
                  )}
                  {canDelete && (
                    <button type="button" onClick={() => setDeleteId(center._id)} className={teacherActionDelete}>
                      Delete
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">No centers found.</p>
      )}

      {/* Add center Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Add center</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-3.5 pt-2 text-xs"
          >
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">Center Name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Kandy Campus" className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">Address</label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g. 45 Peradeniya Road" className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">Phone</label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+94 81 234 5678" className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">Timezone</label>
              <Select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="h-10 rounded-xl">
                <option value="Asia/Colombo">Asia/Colombo (GMT+5:30)</option>
                <option value="Asia/Dubai">Asia/Dubai (GMT+4:00)</option>
                <option value="Asia/Singapore">Asia/Singapore (GMT+8:00)</option>
                <option value="UTC">UTC (GMT+0:00)</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/London">Europe/London</option>
              </Select>
            </div>
            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} className="rounded-full h-10 text-xs">Cancel</Button>
              <Button type="submit" variant="success" disabled={!name.trim() || createMutation.isPending} className="rounded-full h-10 px-5 text-xs">
                {createMutation.isPending ? "Adding…" : "Add center"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Center Dialog */}
      <Dialog open={!!editingCenter} onOpenChange={(o) => !o && setEditingCenter(null)}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Edit Center</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-3.5 pt-2 text-xs"
          >
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">Center Name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">Address</label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">Phone</label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground block">Timezone</label>
              <Select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="h-10 rounded-xl">
                <option value="Asia/Colombo">Asia/Colombo (GMT+5:30)</option>
                <option value="Asia/Dubai">Asia/Dubai (GMT+4:00)</option>
                <option value="Asia/Singapore">Asia/Singapore (GMT+8:00)</option>
                <option value="UTC">UTC (GMT+0:00)</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/London">Europe/London</option>
              </Select>
            </div>
            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" onClick={() => setEditingCenter(null)} className="rounded-full h-10 text-xs">Cancel</Button>
              <Button type="submit" disabled={!name.trim() || updateMutation.isPending} className="rounded-full h-10 px-5 text-xs">
                {updateMutation.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Delete center?"
        description="This action cannot be undone."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleteId) await deleteMutation.mutateAsync(deleteId);
        }}
      />
    </div>
  );
}
