"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { AdminSectionHeader, AdminSurface } from "@/components/admin/AdminUI";
import { TeacherHeading } from "@/components/teacher/TeacherUI";
import { cn } from "@/lib/utils";

interface SystemSettingsData {
  performanceWeights: {
    marks: number;
    attendance: number;
    improvement?: number;
  };
  groupThresholds: {
    excellent: number;
    medium: number;
  };
  gradeScale: Array<{
    grade: string;
    min: number;
  }>;
}

export default function SystemSettingsPage() {
  const queryClient = useQueryClient();

  const { data: settingsData, isLoading, refetch } = useQuery<{ data: SystemSettingsData }>({
    queryKey: ["system-settings"],
    queryFn: async () => {
      const res = await fetch("/api/v1/settings");
      if (!res.ok) throw new Error("Failed to load settings");
      return res.json();
    },
  });

  if (isLoading) {
    return <Skeleton className="h-96 rounded-[24px]" />;
  }

  const settings = settingsData?.data;
  if (!settings) return <p role="alert" className="rounded-xl border p-4 text-sm">Couldn’t load system settings. <button type="button" className="min-h-11 font-semibold text-primary" onClick={() => void refetch()}>Try again</button></p>;

  return (
    <SystemSettingsForm
      settings={settings}
      onSaved={() => queryClient.invalidateQueries({ queryKey: ["system-settings"] })}
    />
  );
}

function SystemSettingsForm({
  settings,
  onSaved,
}: {
  settings: SystemSettingsData;
  onSaved: () => void;
}) {
  const [marksWeight, setMarksWeight] = React.useState(Math.round(settings.performanceWeights.marks * 100));
  const [attendanceWeight, setAttendanceWeight] = React.useState(Math.round(settings.performanceWeights.attendance * 100));
  const [improvementWeight, setImprovementWeight] = React.useState(Math.round((settings.performanceWeights.improvement ?? 0) * 100));
  const [excellentMin, setExcellentMin] = React.useState(settings.groupThresholds.excellent);
  const [mediumMin, setMediumMin] = React.useState(settings.groupThresholds.medium);
  const [gradeScale, setGradeScale] = React.useState(settings.gradeScale);

  const totalWeight = marksWeight + attendanceWeight + improvementWeight;
  const isWeightsValid = totalWeight === 100;

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!isWeightsValid) throw new Error("Weights must sum to 100%");
      const res = await fetch("/api/v1/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          performanceWeights: {
            marks: marksWeight / 100,
            attendance: attendanceWeight / 100,
            improvement: improvementWeight / 100,
          },
          groupThresholds: { excellent: excellentMin, medium: mediumMin },
          gradeScale,
        }),
      });
      if (!res.ok) throw new Error("Failed to save settings");
      return res.json();
    },
    onSuccess: () => {
      toast.success("Settings saved");
      onSaved();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleGradeChange = (index: number, newMin: number) => {
    const updated = [...gradeScale];
    updated[index] = { ...updated[index], min: newMin };
    setGradeScale(updated);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        updateMutation.mutate();
      }}
      className="space-y-6"
    >
      <TeacherHeading title="System settings" />


      <div className="grid gap-6 md:grid-cols-2">
        <AdminSurface className="p-4 sm:p-5 space-y-4">
          <AdminSectionHeader title="Score weights" />
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div>
              <label className="font-semibold block mb-1">Marks %</label>
              <Input type="number" min={0} max={100} value={marksWeight} onChange={(e) => setMarksWeight(Number(e.target.value))} className="h-10 rounded-xl" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Attendance %</label>
              <Input type="number" min={0} max={100} value={attendanceWeight} onChange={(e) => setAttendanceWeight(Number(e.target.value))} className="h-10 rounded-xl" />
            </div>
            <div>
              <label className="font-semibold block mb-1">Improvement %</label>
              <Input type="number" min={0} max={100} value={improvementWeight} onChange={(e) => setImprovementWeight(Number(e.target.value))} className="h-10 rounded-xl" />
            </div>
          </div>
          <div
            className={cn(
              "px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between font-semibold",
              isWeightsValid
                ? "bg-[var(--admin-surface)] border-[var(--admin-border)] text-foreground"
                : "bg-destructive/10 border-destructive/30 text-destructive"
            )}
          >
            <span>{isWeightsValid ? "Total weight" : "Weights must add up to 100%"}</span>
            <span className="tabular-nums font-bold">{totalWeight}%</span>
          </div>
        </AdminSurface>

        <AdminSurface className="p-4 sm:p-5 space-y-4">
          <AdminSectionHeader title="Progress groups" />
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <label className="font-semibold block mb-1">Doing well from (%)</label>
              <Input type="number" min={0} max={100} value={excellentMin} onChange={(e) => setExcellentMin(Number(e.target.value))} className="h-10 rounded-xl" />
            </div>
            <div>
              <label className="font-semibold block mb-1">On track from (%)</label>
              <Input type="number" min={0} max={100} value={mediumMin} onChange={(e) => setMediumMin(Number(e.target.value))} className="h-9 rounded-xl" />
            </div>
          </div>
        </AdminSurface>
      </div>

      <AdminSurface className="p-6">
        <AdminSectionHeader title="Grade limits" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {gradeScale.map((item, index) => (
            <div key={item.grade} className="p-3.5 rounded-2xl bg-[var(--admin-surface)] border border-[var(--admin-border)] space-y-1.5 text-xs">
              <span className="text-base font-bold block">{item.grade}</span>
              <Input
                type="number"
                min={0}
                max={100}
                aria-label={`Minimum mark for grade ${item.grade}`}
                value={item.min}
                onChange={(e) => handleGradeChange(index, Number(e.target.value))}
                className="h-9 rounded-xl bg-background"
              />
            </div>
          ))}
        </div>
      </AdminSurface>

      <div className="flex justify-end">
        <Button type="submit" disabled={!isWeightsValid || updateMutation.isPending} className="rounded-full h-10 px-6 text-xs font-bold gap-1.5">
          <Save className="size-4" />
          <span>{updateMutation.isPending ? "Saving..." : "Save settings"}</span>
        </Button>
      </div>
    </form>
  );
}
