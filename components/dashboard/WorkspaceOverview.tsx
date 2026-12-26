import { Suspense } from "react";
import { connection } from "next/server";
import { requireAuth, getStaffGrantedTargetIds } from "@/core/auth";
import { localTimeAt } from "@/core/academic";
import { connectDB, toObjectId } from "@/core/db";
import { toLocalDateKey, formatTimeRange } from "@/lib/format";
import { ClassModel, Enrollment, Subject } from "@/modules/learning/models";
import { Assessment, Mark } from "@/modules/assessments/models";
import { Announcement, noticeAudience } from "@/modules/notices/models";
import { Organization, Center } from "@/modules/organizations/models";
import { Release } from "@/modules/releases/models";
import { computePercentage } from "@/modules/reporting/calculations";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { LoadingState } from "@/components/shared/StateBlocks";
import { EventCalendar, type CalendarEvent } from "@/components/shared/EventCalendar";

function expandClassSchedules(
  classes: Array<{
    _id: { toString(): string };
    slug: string;
    title: string;
    room?: string;
    specialDates?: string[];
    schedule: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
  }>,
  linkBase: (c: { _id: { toString(): string }; slug: string }) => string
): CalendarEvent[] {
  return classes.flatMap(c => [
    ...c.schedule.map((slot, index) => ({
    id: `cls-${c._id}-${index}`,
    title: c.title,
    weekday: slot.dayOfWeek,
    time: slot.startTime,
    category: "Class",
    description: `${formatTimeRange(slot.startTime, slot.endTime)}${c.room ? ` • ${c.room}` : ""}`,
    href: linkBase(c),
    tone: "success" as const,
    })),
    ...(c.specialDates ?? []).filter(day => !c.schedule.some(slot =>
      slot.dayOfWeek === new Date(day + "T00:00:00Z").getUTCDay()
    )).map(day => ({
      id: `special-${c._id}-${day}`, dateKey: day, title: c.title, category: "Class",
      description: c.room, href: linkBase(c), tone: "success" as const,
    })),
  ]);
}

function assessmentToEvent(
  a: {
    _id: { toString(): string };
    title: string;
    type: string;
    localDate: string;
    scheduledAt: Date;
    maxMarks: number;
    state: string;
  },
  href: string, zone: string
): CalendarEvent {
  const isExam = a.type === "exam";
  return {
    id: `asmt-${a._id.toString()}`,
    title: a.title,
    dateKey: a.localDate,
    time: localTimeAt(a.scheduledAt, zone),
    category: isExam ? "Exam" : a.type.charAt(0).toUpperCase() + a.type.slice(1),
    description: `Max ${a.maxMarks} marks • ${a.state}`,
    href,
    tone: a.state === "published" ? "info" : isExam ? "danger" : "warning",
  };
}

async function DashboardLoader({ calendarOnly }: { calendarOnly: boolean }) {
  await connection();
  const ctx = await requireAuth();
  await connectDB();

  const now = new Date();
  const todayKey = toLocalDateKey(now, ctx.centerTimezone);

  if (ctx.activeRole === "super_admin") {
    const [orgCount, centerCount, notices, releases] = await Promise.all([
      Organization.countDocuments(),
      Center.countDocuments(),
      Announcement.find({ scope: "platform", state: "published" })
        .sort({ publishedAt: -1, _id: -1 })
        .limit(5)
        .lean(),
      Release.find().sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const calendarEvents: CalendarEvent[] = [
      ...releases.map((r) => ({
        id: `rel-${r._id.toString()}`,
        title: `Release v${r.version}`,
        dateKey: r.publishedAt
          ? toLocalDateKey(r.publishedAt, ctx.centerTimezone)
          : todayKey,
        category: "Release",
        description: r.notes,
        href: "/releases",
        tone: "info" as const,
      })),
      ...notices.map((n) => ({
        id: `notice-${n._id.toString()}`,
        title: n.title,
        dateKey: n.publishedAt
          ? toLocalDateKey(n.publishedAt, ctx.centerTimezone)
          : todayKey,
        category: "Notice",
        description: n.body,
        href: "/announcements",
        tone: "neutral" as const,
      })),
    ];

    if (calendarOnly) return <EventCalendar events={calendarEvents} initialDateKey={todayKey} />;
    return (
      <DashboardClient
        role="super_admin"
        displayName={ctx.displayName}
        centerName="Platform Administration"
        todayKey={todayKey}
        stats={[
          { label: "Organizations", value: String(orgCount), href: "/organizations" },
          { label: "Centers", value: String(centerCount), href: "/organizations" },
        ]}
        classes={[]}
        assessments={[]}
        notices={notices.slice(0, 3).map((n) => ({
          id: n._id.toString(),
          title: n.title,
          body: n.body,
          scope: n.scope,
        }))}
        calendarEvents={calendarEvents}
      />
    );
  }

  if (ctx.activeRole === "owner" || ctx.activeRole === "branch_admin") {
    const [centerCount, classList, subjectCount, assessments, notices] = await Promise.all([
      ctx.activeRole === "owner" && ctx.organizationObjectId
        ? Center.countDocuments({ organizationId: ctx.organizationObjectId, status: "active" })
        : 0,
      ctx.centerObjectId
        ? ClassModel.find({
            organizationId: ctx.organizationObjectId,
            centerId: ctx.centerObjectId,
            status: "active",
          }).lean()
        : Promise.resolve([]),
      ctx.centerObjectId
        ? Subject.countDocuments({
            organizationId: ctx.organizationObjectId,
            centerId: ctx.centerObjectId,
            status: "active",
          })
        : 0,
      ctx.centerObjectId
        ? Assessment.find({
            organizationId: ctx.organizationObjectId,
            centerId: ctx.centerObjectId,
            state: { $ne: "archived" },
          }).lean()
        : Promise.resolve([]),
      Announcement.find({
        ...noticeAudience(),
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        state: "published",
      })
        .sort({ publishedAt: -1, _id: -1 })
        .limit(5)
        .lean(),
    ]);

    const calendarEvents: CalendarEvent[] = [
      ...expandClassSchedules(classList, (c) => `/classes/${c.slug}`),
      ...assessments.map((a) => assessmentToEvent(a, `/evaluate-marks?assessmentId=${a._id.toString()}`, ctx.centerTimezone)),
      ...notices.map((n) => ({
        id: `notice-${n._id.toString()}`,
        title: n.title,
        dateKey: n.publishedAt
          ? toLocalDateKey(n.publishedAt, ctx.centerTimezone)
          : todayKey,
        category: "Notice",
        description: n.body,
        href: "/announcements",
        tone: "neutral" as const,
      })),
    ];

    if (calendarOnly) return <EventCalendar events={calendarEvents} initialDateKey={todayKey} />;
    return (
      <DashboardClient
        role={ctx.activeRole}
        displayName={ctx.displayName}
        centerName={ctx.centerName ?? "Center"}
        todayKey={todayKey}
        stats={[
          ctx.activeRole === "owner" ? { label: "Centers", value: String(centerCount), href: "/centers" } : { label: "Tests", value: String(assessments.length), href: "/exams" },
          { label: "Subjects", value: String(subjectCount), href: "/subjects" },
          { label: "Classes", value: String(classList.length), href: "/classes" },
        ]}
        classes={[]}
        assessments={[]}
        notices={notices.slice(0, 3).map((n) => ({
          id: n._id.toString(),
          title: n.title,
          body: n.body,
          scope: n.scope,
        }))}
        calendarEvents={calendarEvents}
      />
    );
  }

  if (ctx.activeRole === "teacher") {
    const scope = {
      organizationId: ctx.organizationObjectId!,
      centerId: ctx.centerObjectId!,
      teacherOwnerId: ctx.userObjectId,
    };
    const [subjectCount, classes, allAssessments] = await Promise.all([
      Subject.countDocuments({
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        status: "active",
      }),
      ClassModel.find({ ...scope, status: "active" })
        .sort({ createdAt: -1, _id: -1 })
        .lean(),
      Assessment.find({
        ...scope,
        state: { $ne: "archived" },
      })
        .sort({ createdAt: -1, _id: -1 })
        .lean(),
    ]);

    const pendingAssessments = allAssessments
      .filter((a) => a.scheduledAt <= now && ["scheduled", "draft", "ready"].includes(a.state))
      .slice(0, 5);

    const classIds = classes.map((c) => c._id);
    const counts =
      classIds.length > 0
        ? await Enrollment.aggregate([
            {
              $match: {
                classId: { $in: classIds },
                teacherOwnerId: ctx.userObjectId,
                status: "active",
              },
            },
            { $group: { _id: "$classId", count: { $sum: 1 } } },
          ])
        : [];
    const countMap = new Map(
      counts.map((c: { _id: { toString(): string }; count: number }) => [
        c._id.toString(),
        c.count,
      ])
    );

    const nextStep =
      subjectCount === 0
        ? { label: "Add subject", href: "/subjects", hint: "Step 1: Add your first subject" }
        : classes.length === 0
        ? { label: "Add class", href: "/classes", hint: "Step 2: Create a class to start teaching" }
        : null;

    const calendarEvents: CalendarEvent[] = [
      ...expandClassSchedules(classes, (c) => `/attendance?classId=${c._id.toString()}`),
      ...allAssessments.map((a) =>
        assessmentToEvent(a, `/evaluate-marks?assessmentId=${a._id.toString()}`, ctx.centerTimezone)
      ),
    ];

    if (calendarOnly) return <EventCalendar events={calendarEvents} initialDateKey={todayKey} />;
    return (
      <DashboardClient
        role="teacher"
        displayName={ctx.displayName}
        centerName={ctx.centerName ?? "Center"}
        todayKey={todayKey}
        nextStep={nextStep}
        stats={[]}
        classes={classes.slice(0, 6).map((c) => ({
          id: c._id.toString(),
          slug: c.slug,
          title: c.title,
          grade: c.grade,
          studentCount: countMap.get(c._id.toString()) ?? 0,
          schedule: c.schedule,
        }))}
        assessments={pendingAssessments.map((a) => ({
          id: a._id.toString(),
          slug: a.slug,
          title: a.title,
          localDate: a.localDate,
          maxMarks: a.maxMarks,
          state: a.state,
        }))}
        notices={[]}
        calendarEvents={calendarEvents}
      />
    );
  }

  if (ctx.activeRole === "student" && ctx.studentProfileId) {
    const enrollments = await Enrollment.find({
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      studentId: toObjectId(ctx.studentProfileId),
      status: "active",
    }).lean();
    const classIds = enrollments.map((e) => e.classId);
    const [classes, allAssessments, latestMarks, notices] = await Promise.all([
      ClassModel.find({ _id: { $in: classIds }, status: "active" }).sort({ createdAt: -1, _id: -1 }).lean(),
      Assessment.find({
        classId: { $in: classIds },
        state: { $ne: "archived" },
      }).lean(),
      Mark.find({
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        studentId: toObjectId(ctx.studentProfileId),
        publishedAt: { $ne: null },
      })
        .sort({ publishedAt: -1, _id: -1 })
        .limit(4)
        .lean(),
      Announcement.find({
        organizationId: ctx.organizationObjectId,
        state: "published",
        $or: [
          { scope: "organization" },
          { scope: "center", centerId: ctx.centerObjectId },
          { scope: "class", centerId: ctx.centerObjectId, classId: { $in: classIds } },
        ],
        $and: [noticeAudience(toObjectId(ctx.studentProfileId))],
      })
        .sort({ publishedAt: -1, _id: -1 })
        .limit(5)
        .lean(),
    ]);
    const assessMap = new Map(allAssessments.map((a) => [a._id.toString(), a]));
    const classSlugs = new Map(classes.map(c => [String(c._id), c.slug]));

    const calendarEvents: CalendarEvent[] = [
      ...expandClassSchedules(classes, (c) => `/classes/${c.slug}`),
      ...allAssessments.flatMap((a) => {
        const published = a.state === "published";
        const slug = classSlugs.get(String(a.classId));
        if (!published && !slug) return [];
        const target = published ? "/marks" : `/classes/${slug}`;
        return assessmentToEvent(
          { ...a, state: published ? "published" : "scheduled" },
          `${target}?assessmentId=${a._id}`,
          ctx.centerTimezone
        );
      }),
      ...notices.map((n) => ({
        id: `notice-${n._id.toString()}`,
        title: n.title,
        dateKey: n.publishedAt
          ? toLocalDateKey(n.publishedAt, ctx.centerTimezone)
          : todayKey,
        category: "Notice",
        description: n.body,
        href: "/announcements",
        tone: "neutral" as const,
      })),
    ];

    if (calendarOnly) return <EventCalendar events={calendarEvents} initialDateKey={todayKey} />;
    return (
      <DashboardClient
        role="student"
        displayName={ctx.displayName}
        centerName={ctx.centerName ?? "Center"}
        todayKey={todayKey}
        stats={[]}
        classes={classes.map((c) => ({
          id: c._id.toString(),
          slug: c.slug,
          title: c.title,
          grade: c.grade,
          studentCount: 0,
          schedule: c.schedule,
        }))}
        assessments={latestMarks.map((m) => {
          const a = assessMap.get(m.assessmentId.toString());
          const pct = computePercentage(m.score, m.maxMarksSnapshot);
          return {
            id: m._id.toString(),
            slug: a?.slug ?? "",
            title: a?.title ?? "Result",
            localDate: a?.localDate ?? "",
            maxMarks: m.maxMarksSnapshot,
            state: "published",
            scoreLabel:
              m.resultState === "scored" && m.score !== null
                ? `${m.score}/${m.maxMarksSnapshot} (${pct?.toFixed(1)}%)`
                : m.resultState,
          };
        })}
        notices={notices.slice(0, 3).map((n) => ({
          id: n._id.toString(),
          title: n.title,
          body: n.body,
          scope: n.scope,
          resultAssessmentId: n.resultAssessmentId?.toString(),
        }))}
        calendarEvents={calendarEvents}
      />
    );
  }

  // Staff dashboard with granted classes/assessments
  const grantedClassIds = await getStaffGrantedTargetIds(ctx, "class");
  const grantedAssessIds = await getStaffGrantedTargetIds(ctx, "assessment");
  const marksIds = await getStaffGrantedTargetIds(ctx, "assessment", "enter_marks");
  const [staffClasses, staffAssessments] = await Promise.all([
    grantedClassIds.length > 0
      ? ClassModel.find({ _id: { $in: grantedClassIds }, status: "active" }).sort({ createdAt: -1, _id: -1 }).lean()
      : Promise.resolve([]),
    grantedAssessIds.length > 0
      ? Assessment.find({ _id: { $in: grantedAssessIds }, state: { $ne: "archived" } }).lean()
      : Promise.resolve([]),
  ]);

  const staffEvents: CalendarEvent[] = [
    ...expandClassSchedules(staffClasses, (c) => `/attendance?classId=${c._id.toString()}`),
    ...staffAssessments.map((a) =>
      assessmentToEvent(a, `/${marksIds.some(id => id.equals(a._id)) ? "evaluate-marks" : "attendance"}?assessmentId=${a._id.toString()}`, ctx.centerTimezone)
    ),
  ];

  if (calendarOnly) return <EventCalendar events={staffEvents} initialDateKey={todayKey} />;
  return (
    <DashboardClient
      role={ctx.activeRole}
      displayName={ctx.displayName}
      centerName={ctx.centerName ?? "Center"}
      todayKey={todayKey}
      stats={[]}
      classes={staffClasses.map((c) => ({
        id: c._id.toString(),
        slug: c.slug,
        title: c.title,
        grade: c.grade,
        studentCount: 0,
        schedule: c.schedule,
      }))}
      assessments={[]}
      notices={[]}
      calendarEvents={staffEvents}
    />
  );
}

export function WorkspaceOverview({ calendarOnly = false }: { calendarOnly?: boolean }) {
  return (
    <Suspense fallback={<LoadingState rows={4} />}>
      <DashboardLoader calendarOnly={calendarOnly} />
    </Suspense>
  );
}
