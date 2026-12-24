"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { matchClassScheduleForDate, type ClassScheduleShape } from "@/modules/attendance/schedule";
import { checkAssessmentEvaluationWindow } from "@/modules/marks/evaluation-window";
import { useTeacherClock } from "./useTeacherClock";
import { TeacherHeading, TeacherLink, TeacherStatus, teacherDate, teacherPanel, teacherPrimary, teacherTime } from "./TeacherUI";

interface ClassItem {
  id: string;
  slug: string;
  name: string;
  status: string;
  schedule?: ClassScheduleShape;
}

interface TestItem {
  id: string;
  slug: string;
  title: string;
  status: string;
  sessions: Array<{ date: string; startTime: string; endTime: string }>;
}

export function TeacherDashboardView() {
  const { user, hasPermission, hasAnyPermission } = useAuth();
  const { now, timeZone, today } = useTeacherClock();

  const canSeeClasses = hasAnyPermission(["classes.view", "attendance.view", "attendance.mark", "attendance.create", "marks.evaluate", "marks.view"]);
  const canSeeTests = hasAnyPermission(["exams.view", "attendance.view", "attendance.mark", "marks.evaluate", "marks.view"]);
  const canTakeAttendance = hasAnyPermission(["attendance.view", "attendance.mark", "attendance.create"]);
  const classes = useQuery<{ data: ClassItem[] }>({
    queryKey: ["classes", "teacher", user?.centerId],
    enabled: canSeeClasses,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/v1/classes", { signal });
      if (!response.ok) throw new Error("Couldn’t load classes.");
      return response.json();
    },
  });
  const tests = useQuery<{ data: TestItem[] }>({
    queryKey: ["exams", "teacher", user?.centerId],
    enabled: canSeeTests,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/v1/exams", { signal });
      if (!response.ok) throw new Error("Couldn’t load tests.");
      return response.json();
    },
  });
  const todayClasses = today ? (classes.data?.data ?? [])
    .filter((item) => item.status === "active")
    .map((item) => ({ item, slot: matchClassScheduleForDate(item.schedule, today) }))
    .filter(({ slot }) => slot.scheduled)
    .sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime)) : [];
  const upcoming = today ? (tests.data?.data ?? [])
    .filter((test) => test.status === "scheduled" || test.status === "ongoing")
    .flatMap((test) => test.sessions.filter((slot) => slot.date >= today).map((slot) => ({ test, slot })))
    .sort((a, b) => a.slot.date.localeCompare(b.slot.date) || a.slot.startTime.localeCompare(b.slot.startTime))
    .slice(0, 3) : [];
  const waiting = now ? (tests.data?.data ?? []).filter((test) =>
    test.status !== "completed" && test.status !== "draft" &&
    checkAssessmentEvaluationWindow({ ...test, now, timeZone }).hasEnded,
  ) : [];

  return (
    <div className="space-y-5">
      <TeacherHeading title="Today" subtitle={teacherDate(today)} />
      {canSeeClasses && (
        <section className="rounded-3xl border bg-secondary p-4 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4">
            <h2 className="text-lg font-semibold">Today’s classes</h2>
            {hasPermission("classes.view") && <TeacherLink href="/classes">All classes</TeacherLink>}
          </div>
          {classes.isPending || !today ? <TeacherStatus>Loading classes…</TeacherStatus> : classes.isError ? (
            <TeacherStatus retry={() => void classes.refetch()}>Couldn’t load classes.</TeacherStatus>
          ) : todayClasses.length ? (
            <ul className="divide-y rounded-2xl border bg-background px-3 sm:px-5">
              {todayClasses.map(({ item, slot }) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    {hasPermission("classes.view") ? <Link className="font-semibold break-words hover:underline" href={`/classes/${item.slug || item.id}`}>{item.name}</Link> : <p className="font-semibold break-words">{item.name}</p>}
                    <p className="mt-1 text-sm text-muted-foreground">{teacherTime(slot.startTime)} – {teacherTime(slot.endTime)}</p>
                  </div>
                  {canTakeAttendance && <Link className={teacherPrimary} href={`/attendance?classId=${item.id}&date=${today}`}>Attendance</Link>}
                </li>
              ))}
            </ul>
          ) : <TeacherStatus>No classes today.</TeacherStatus>}
        </section>
      )}
      {canSeeTests && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {hasPermission("marks.evaluate") && (
            <section className={teacherPanel}>
              <h2 className="mb-3 font-semibold">Marks to enter</h2>
              {tests.isPending || !now ? <TeacherStatus>Loading tests…</TeacherStatus> : tests.isError ? (
                <TeacherStatus retry={() => void tests.refetch()}>Couldn’t load tests.</TeacherStatus>
              ) : waiting.length ? (
                <ul className="divide-y">
                  {waiting.slice(0, 3).map((test) => <li key={test.id} className="break-words"><TeacherLink href={`/evaluate-marks?assessmentId=${test.id}`}>{test.title}</TeacherLink></li>)}
                </ul>
              ) : <TeacherStatus>No tests waiting for marks.</TeacherStatus>}
              {waiting.length > 3 && <TeacherLink href="/exams?show=marks">See all</TeacherLink>}
            </section>
          )}
          <section className={teacherPanel}>
            <h2 className="mb-3 font-semibold">Upcoming tests</h2>
            {tests.isPending || !today ? <TeacherStatus>Loading tests…</TeacherStatus> : tests.isError ? (
              <TeacherStatus retry={() => void tests.refetch()}>Couldn’t load tests.</TeacherStatus>
            ) : upcoming.length ? (
              <ul className="divide-y">
                {upcoming.map(({ test, slot }, index) => (
                  <li key={`${test.id}-${slot.date}-${index}`} className="py-2.5">
                    {hasPermission("exams.view") ? <Link href={`/exams/${test.slug || test.id}`} className="text-sm font-semibold break-words hover:underline">{test.title}</Link> : <p className="text-sm font-semibold break-words">{test.title}</p>}
                    <p className="mt-1 text-sm text-muted-foreground">{slot.date === today ? "Today" : teacherDate(slot.date)} · {teacherTime(slot.startTime)}</p>
                  </li>
                ))}
              </ul>
            ) : <TeacherStatus>No upcoming tests.</TeacherStatus>}
            {hasPermission("exams.view") && <TeacherLink href="/exams">All tests</TeacherLink>}
          </section>
        </div>
      )}
    </div>
  );
}
