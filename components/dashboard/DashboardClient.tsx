"use client";

import { StudySummary } from "./StudySummary";
import { StudentNoticeCard } from "@/components/shared/StudentNoticeCard";
import { useListFilters } from "@/components/shared/useListFilters";
import Image from "next/image";
import Link from "next/link";
import type { ActiveRole } from "@/core/auth";
import { formatScheduleSummary } from "@/lib/format";
import { ActionButton } from "@/components/shared/ActionButton";
import { DataCard, PageHeader, StatusText } from "@/components/shared/DataCard";
import { EmptyState } from "@/components/shared/StateBlocks";
import { EventCalendar, type CalendarEvent } from "@/components/shared/EventCalendar";

export interface DashboardProps {
  role: ActiveRole;
  displayName: string;
  centerName: string;
  todayKey?: string;
  nextStep?: { label: string; href: string; hint: string } | null;
  stats: Array<{ label: string; value: string; href: string }>;
  classes: Array<{
    id: string;
    slug: string;
    title: string;
    grade: number;
    studentCount: number;
    schedule: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
  }>;
  assessments: Array<{
    id: string;
    slug: string;
    title: string;
    localDate: string;
    maxMarks: number;
    state: string;
    scoreLabel?: string;
  }>;
  notices: Array<{ id: string; title: string; body: string; scope: string; resultAssessmentId?: string }>;
  calendarEvents: CalendarEvent[];
}

const ROLE_HERO: Record<
  ActiveRole,
  { image: string; alt: string; tagline: string }
> = {
  super_admin: {
    image: "/images/lms/dashboard-admin.jpg",
    alt: "Platform administrator with laptop",
    tagline: "Manage organizations, centers, audit logs, and platform releases.",
  },
  owner: {
    image: "/images/lms/dashboard-owner.jpg",
    alt: "Center owner holding folder",
    tagline: "Oversee your branches, teachers, classes, and upcoming events.",
  },
  branch_admin: {
    image: "/images/lms/dashboard-owner.jpg",
    alt: "Branch administrator",
    tagline: "Coordinate your center schedule, teachers, and students.",
  },
  teacher: {
    image: "/images/lms/today-teacher.png",
    alt: "Teacher holding daily planner",
    tagline: "Check today’s classes, take attendance, and enter test marks.",
  },
  staff: {
    image: "/images/lms/dashboard-staff.jpg",
    alt: "Staff coordinator holding attendance clipboard",
    tagline: "View your assigned classes and daily delegated tasks.",
  },
  student: {
    image: "/images/lms/dashboard-student.png",
    alt: "Student holding notebook and backpack",
    tagline: "Track your classes, upcoming tests, published marks, and notices.",
  },
};

export function DashboardClient({
  role,
  displayName,
  centerName,
  todayKey,
  nextStep,
  stats,
  classes,
  assessments,
  notices,
  calendarEvents,
}: DashboardProps) {
  const firstName = displayName.split(" ")[0] || displayName;
  const heading =
    role === "teacher" ? `Today, ${firstName}` : `Hello, ${firstName}`;

  const classList = useListFilters(classes, "classes", c => c.title + " " + formatScheduleSummary(c.schedule), {
    grades: c => "Grade " + c.grade,
  });
  const testList = useListFilters(assessments, "tests", t => t.title + " " + t.localDate, {
    ...(role === "teacher" ? { statuses: (t: DashboardProps["assessments"][number]) => t.state } : {}),
    months: t => t.localDate.slice(0, 7),
  });
  const noticeList = useListFilters(notices, "notices", n => n.title + " " + n.body, { audiences: n => n.scope });
  const nextClass = classes[0] ?? null;
  const hero = ROLE_HERO[role];

  return (
    <div className="space-y-6">
      <PageHeader
        title={heading}
        subtitle={centerName}
        action={
          role === "teacher" && nextClass ? (
            <ActionButton intent="primary" asChild>
              <Link href={`/attendance?classId=${nextClass.id}`}>Take attendance</Link>
            </ActionButton>
          ) : role === "super_admin" ? (
            <ActionButton intent="primary" asChild>
              <Link href="/organizations">Manage organizations</Link>
            </ActionButton>
          ) : role === "owner" ? (
            <ActionButton intent="primary" asChild>
              <Link href="/centers">Manage centers</Link>
            </ActionButton>
          ) : undefined
        }
      />

      {/* Welcoming role hero illustration card */}
      <section className="flex flex-col sm:flex-row items-center gap-5 rounded-[24px] border border-border bg-primary-soft/50 p-5 sm:p-6">
        <div className="relative h-28 w-28 sm:h-32 sm:w-32 shrink-0">
          <Image
            src={hero.image}
            alt={hero.alt}
            fill
            priority
            sizes="128px"
            className="object-contain illustration-blend"
          />
        </div>
        <div className="flex-1 text-center sm:text-left">
          <h2 className="text-[1.375rem] font-bold text-foreground">
            {nextStep ? "Get started" : centerName}
          </h2>
          <p className="mt-1 text-base text-muted-foreground">
            {nextStep ? nextStep.hint : hero.tagline}
          </p>
          {nextStep && (
            <div className="mt-4">
              <ActionButton intent="primary" asChild>
                <Link href={nextStep.href}>{nextStep.label}</Link>
              </ActionButton>
            </div>
          )}
        </div>
      </section>

      {role === "student" && <StudySummary />}

      {/* Owner / Super Admin concise action summaries */}
      {stats.length > 0 && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stats.map((s) => (
            <DataCard
              key={s.label}
              title={s.label}
              highlight={<span className="text-[1.75rem] font-bold">{s.value}</span>}
              actions={
                <ActionButton intent="neutral" asChild>
                  <Link href={s.href}>Open</Link>
                </ActionButton>
              }
            />
          ))}
        </section>
      )}

      {/* Read-only EventCalendar for every role */}
      <EventCalendar
        events={calendarEvents}
        initialDateKey={todayKey}
        weekStartsOn={1}
      />

      {/* Teacher Today view */}
      {role === "teacher" && !nextStep && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="space-y-3 lg:col-span-2">
            <h2 className="text-[1.25rem] font-semibold text-foreground">Your classes</h2>
            {classList.controls}
            {classes.length === 0 ? (
              <EmptyState
                title="No classes yet"
                description="Add your first class to take attendance and record marks."
                imageSrc="/images/lms/empty-books.png"
                action={
                  <ActionButton intent="primary" asChild>
                    <Link href="/classes">Add class</Link>
                  </ActionButton>
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {classList.items.map((c) => (
                  <DataCard
                    key={c.id}
                    title={c.title}
                    meta={formatScheduleSummary(c.schedule)}
                    highlight={`${c.studentCount} student${c.studentCount === 1 ? "" : "s"}`}
                    actions={
                      <>
                        <ActionButton intent="primary" asChild>
                          <Link href={`/attendance?classId=${c.id}`}>Attendance</Link>
                        </ActionButton>
                        <ActionButton intent="neutral" asChild>
                          <Link href={`/classes/${c.slug}`}>Open</Link>
                        </ActionButton>
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-[1.25rem] font-semibold text-foreground">Tests needing marks</h2>
            {testList.controls}
            {assessments.length === 0 ? (
              <EmptyState
                title="All caught up"
                description="No tests are waiting for marks right now."
                imageSrc="/images/lms/empty-checklist.png"
              />
            ) : (
              <div className="space-y-3">
                {testList.items.map((a) => (
                  <DataCard
                    key={a.id}
                    title={a.title}
                    meta={a.localDate}
                    status={<StatusText tone="warning">{a.state}</StatusText>}
                    actions={
                      <ActionButton intent="primary" asChild>
                        <Link href={`/evaluate-marks?assessmentId=${a.id}`}>Enter marks</Link>
                      </ActionButton>
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Student Home */}
      {role === "student" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <h2 className="text-[1.25rem] font-semibold text-foreground">Latest published marks</h2>
            {testList.controls}
            {assessments.length === 0 ? (
              <EmptyState
                title="No published results yet"
                description="Your teachers will publish marks here once tests are graded."
                imageSrc="/images/lms/empty-checklist.png"
              />
            ) : (
              <div className="space-y-3">
                {testList.items.map((a) => (
                  <DataCard
                    key={a.id}
                    title={a.title}
                    meta={a.localDate}
                    highlight={a.scoreLabel}
                    actions={
                      <ActionButton intent="neutral" asChild>
                        <Link href="/analysis">View progress</Link>
                      </ActionButton>
                    }
                  />
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-[1.25rem] font-semibold text-foreground">My classes</h2>
            {classList.controls}
            {classes.length === 0 ? (
              <EmptyState
                title="No classes yet"
                description="You will see your classes here once enrolled."
                imageSrc="/images/lms/empty-books.png"
              />
            ) : (
              <div className="space-y-3">
                {classList.items.map((c) => (
                  <DataCard
                    key={c.id}
                    title={c.title}
                    meta={formatScheduleSummary(c.schedule)}
                    actions={
                      <ActionButton intent="neutral" asChild>
                        <Link href={`/classes/${c.slug}`}>View class</Link>
                      </ActionButton>
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Notices preview when present */}
      {notices.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[1.25rem] font-semibold text-foreground">Recent notices</h2>
          {noticeList.controls}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {noticeList.items.map((n) => role === "student" ? (
              <StudentNoticeCard key={n.id} notice={n} />
            ) : (
              <DataCard
                key={n.id}
                title={n.title}
                meta={<span className="line-clamp-2">{n.body}</span>}
                status={<StatusText tone="info">{n.scope}</StatusText>}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
