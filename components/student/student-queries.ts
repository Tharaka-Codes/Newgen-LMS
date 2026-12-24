"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { StudentMarkItem } from "./MarkDetailSheet";
import type { StudentAnnouncement } from "./NewsReaderSheet";

async function getData<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Couldn’t load data.");
  const result: { data: T } = await response.json();
  return result.data;
}

export function useStudentMarks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["student-marks", user?.id],
    queryFn: async ({ signal }) => {
      const marks = await getData<StudentMarkItem[]>("/api/v1/marks", signal);
      return [...marks].sort((a, b) => b.date.localeCompare(a.date));
    },
    enabled: !!user?.id,
  });
}

export function useStudentNotices() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["student-announcements", user?.id, user?.centerId],
    queryFn: ({ signal }) => getData<StudentAnnouncement[]>("/api/v1/announcements", signal),
    enabled: !!user?.id,
  });
}

export function useStudentHome() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["student-home", user?.id, user?.centerId],
    queryFn: ({ signal }) => getData<{
      student: { grade?: string; admissionNo?: string };
      nextUp: Array<{ id: string; title: string; subtitle: string; date?: string; time: string; kind: "class" | "test" }>;
      today: string;
    }>("/api/v1/student/home", signal),
    enabled: !!user?.id,
  });
}
