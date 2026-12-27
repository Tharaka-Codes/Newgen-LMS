import { academicWrite } from "@/core/academic";
import { Assessment, AssessmentSession } from "@/modules/assessments/models";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { buildTeacherScopeFilter, hasStaffGrant, requireCenterScope } from "@/core/auth";
import { attendanceSaveSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { formatScheduleSummary, toLocalDateKey } from "@/lib/format";
import { ClassModel, Enrollment } from "@/modules/learning/models";
import { AttendanceEntry, AttendanceSession } from "@/modules/attendance/models";
import { StudentProfile, User } from "@/modules/users/models";

function getUtcDayOfWeek(localDate: string): number {
  const [y, m, d] = localDate.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
}

function isClassScheduledOnDate(
  cls: {
    schedule: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
    specialDates?: string[];
  },
  localDate: string
): boolean {
  if (cls.specialDates?.includes(localDate)) return true;
  if (!cls.schedule || cls.schedule.length === 0) return false;
  const dow = getUtcDayOfWeek(localDate);
  return cls.schedule.some((slot) => slot.dayOfWeek === dow);
}

async function attendanceTarget(ctx: Awaited<ReturnType<typeof requireCenterScope>>, id: string, exam: boolean) {
  if (!isValidObjectId(id)) throw notFound();
  const scope = { organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId,
    ...(ctx.activeRole === "teacher" ? buildTeacherScopeFilter(ctx) : {}) };
  if (ctx.activeRole === "staff" && !await hasStaffGrant({
    ctx, targetType: exam ? "assessment" : "class", targetId: id, action: "attendance",
  })) throw forbidden();
  const assessment = exam ? await Assessment.findOne({ ...scope, _id: toObjectId(id), state: { $ne: "archived" } }).lean() : null;
  if (exam && !assessment) throw notFound();
  const cls = await ClassModel.findOne({ ...scope, _id: assessment?.classId ?? toObjectId(id), status: "active" }).lean();
  if (!cls || (assessment && !assessment.teacherOwnerId.equals(cls.teacherOwnerId))) throw notFound();
  const sitting = assessment ? await AssessmentSession.findOne({
    ...scope, assessmentId: assessment._id, teacherOwnerId: cls.teacherOwnerId, classId: cls._id,
  }).sort({ attempt: -1 }).lean() : null;
  if (exam && !sitting) throw notFound();
  const key = { targetType: exam ? "assessment_session" as const : "class" as const,
    classId: cls._id, assessmentSessionId: sitting?._id ?? null };
  return { cls, assessment, key };
}

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    await connectDB();

    const url = new URL(request.url);
    const classId = url.searchParams.get("classId") || "";
    const todayKey = toLocalDateKey(new Date(), ctx.centerTimezone);
    const assessmentId = url.searchParams.get("assessmentId");
    const { cls, assessment, key } = await attendanceTarget(ctx, assessmentId ?? classId, !!assessmentId);
    const localDate = assessment?.localDate ?? (url.searchParams.get("localDate") || todayKey);
    const isFutureDate = localDate > todayKey;
    const isScheduledDay = !!assessment || isClassScheduledOnDate(cls, localDate);
    const scheduleSummary = assessment ? assessment.title + " · " + localDate : formatScheduleSummary(cls.schedule);

    if (ctx.activeRole === "student") {
      if (!ctx.studentProfileId || !await Enrollment.exists({ classId: cls._id, studentId: toObjectId(ctx.studentProfileId), status: "active" })) throw notFound();
      const session = await AttendanceSession.findOne({ ...key, localDate, state: "finalized" }).lean();
      const entry = session
        ? await AttendanceEntry.findOne({
            sessionId: session._id,
            studentId: toObjectId(ctx.studentProfileId),
          }).lean()
        : null;
      return jsonOk(
        {
          session: session ? { id: session._id.toString(), state: session.state, localDate } : null,
          ownStatus: entry?.status ?? "unmarked",
          roster: [],
          isScheduledDay,
          isFutureDate,
          todayKey,
          scheduleSummary,
          schedule: cls.schedule,
        },
        200,
        requestId
      );
    }

    const session = await AttendanceSession.findOne({
      ...key,
      localDate,
      ...(ctx.activeRole === "teacher" ? { teacherOwnerId: ctx.userObjectId } : {}),
    }).lean();

    const entries = session
      ? await AttendanceEntry.find({ sessionId: session._id, teacherOwnerId: cls.teacherOwnerId }).lean()
      : [];
    const studentIds = session?.state === "finalized"
      ? entries.map(e => e.studentId)
      : await Enrollment.distinct("studentId", {
          classId: cls._id, teacherOwnerId: cls.teacherOwnerId, status: "active",
        });
    const profiles = await StudentProfile.find({ _id: { $in: studentIds } })
      .sort({ createdAt: -1, _id: -1 }).lean();
    const canOpenMarks = !!assessment && (ctx.activeRole === "teacher" ||
      (ctx.activeRole === "staff" && await hasStaffGrant({
        ctx, targetType: "assessment", targetId: String(assessment._id), action: "enter_marks",
      })));

    const users = await User.find({ _id: { $in: profiles.map((p) => p.userId) } })
      .select("displayName")
      .lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u.displayName]));
    const entryMap = new Map(entries.map((e) => [e.studentId.toString(), e]));

    const roster = profiles
      .map((p) => {
        const entry = entryMap.get(p._id.toString());
        return {
          studentId: p._id.toString(),
          displayName: userMap.get(p.userId.toString()) ?? "Student",
          admissionNumber: p.admissionNumber,
          status: entry?.status ?? "unmarked",
          note: entry?.note ?? "",
        };
      });

    return jsonOk(
      {
        session: session
          ? {
              id: session._id.toString(),
              localDate: session.localDate,
              state: session.state,
              revision: session.revision,
              finalizedAt: session.finalizedAt ?? null,
            }
          : null,
        roster,
        canOpenMarks,
        localDate,
        isScheduledDay,
        isFutureDate,
        todayKey,
        scheduleSummary,
        schedule: cls.schedule,
        specialDates: cls.specialDates ?? [],
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    await connectDB();
    const input = await parseJsonBody(request, attendanceSaveSchema);

    if (!["teacher", "staff"].includes(ctx.activeRole)) throw forbidden();
    return await academicWrite(async () => {
      const { cls, assessment, key } = await attendanceTarget(ctx, input.targetId, input.targetType === "assessment_session");
      if (assessment && assessment.localDate !== input.localDate) throw conflict("Check the test date.");
      const todayKey = toLocalDateKey(new Date(), ctx.centerTimezone);
      if (input.localDate > todayKey) {
        throw conflict("Cannot mark attendance for a future date.");
      }

      if (!assessment && !isClassScheduledOnDate(cls, input.localDate)) {
        throw conflict(
          `This class is not scheduled on ${input.localDate}. Please select a day this class takes place (${formatScheduleSummary(cls.schedule)}).`
        );
      }

      // Check existing session for this class + date (regardless of occurrenceKey)
      let session = await AttendanceSession.findOne({
        ...key,
        localDate: input.localDate,
      });

      // Strict immutability rule: once finalized, attendance CANNOT be changed again!
      if (session && session.state === "finalized") {
        throw conflict(
          "Attendance for this date is already finalized and cannot be changed."
        );
      }

      if (input.state === "finalized") {
        const unmarkedCount = input.entries.filter((e) => e.status === "unmarked").length;
        if (unmarkedCount > 0) {
          throw conflict(
            `${unmarkedCount} student${unmarkedCount === 1 ? " is" : "s are"} still unmarked. Mark everyone before finishing attendance.`
          );
        }
      }

      if ((session?.revision ?? 0) !== (input.expectedRevision ?? 0)) {
        throw conflict("Attendance was updated by someone else. Reload and try again.");
      }

      const activeEnrollments = await Enrollment.find({
        classId: cls._id,
        teacherOwnerId: cls.teacherOwnerId,
        status: "active",
      })
        .select("studentId")
        .lean();
      const validIds = new Set(activeEnrollments.map((e) => e.studentId.toString()));

      for (const e of input.entries) {
        if (!validIds.has(e.studentId)) {
          throw forbidden("One or more students do not belong to this class.");
        }
      }

      if (new Set(input.entries.map(e => e.studentId)).size !== input.entries.length ||
          (input.state === "finalized" && validIds.size !== input.entries.length)) throw conflict("Check the full roster before saving.");
      if (!session) {
        session = await AttendanceSession.create({
          organizationId: cls.organizationId,
          centerId: cls.centerId,
          teacherOwnerId: cls.teacherOwnerId,
          ...key,
          occurrenceKey: input.localDate,
          startsAt: assessment?.scheduledAt ?? new Date(`${input.localDate}T08:00:00.000Z`),
          localDate: input.localDate,
          state: input.state,
          revision: 1,
          finalizedBy: input.state === "finalized" ? ctx.userObjectId : null,
          finalizedAt: input.state === "finalized" ? new Date() : null,
          createdBy: ctx.userObjectId,
        });
      } else {
        session.state = input.state;
        session.revision += 1;
        if (input.state === "finalized") {
          session.finalizedBy = ctx.userObjectId;
          session.finalizedAt = new Date();
        }
        await session.save();
      }

      if (input.state === "finalized") {
        await AttendanceEntry.deleteMany({
          sessionId: session._id,
          studentId: { $nin: input.entries.map(e => toObjectId(e.studentId)) },
        });
      }
      const now = new Date();
      for (const e of input.entries) {
        await AttendanceEntry.updateOne(
          {
            sessionId: session._id,
            studentId: toObjectId(e.studentId),
          },
          {
            $set: {
              organizationId: cls.organizationId,
              centerId: cls.centerId,
              teacherOwnerId: cls.teacherOwnerId,
              status: e.status,
              note: e.note ?? "",
              markedBy: ctx.userObjectId,
              markedAt: now,
            },
          },
          { upsert: true }
        );
      }

      await recordAudit({
        actorUserId: ctx.userObjectId,
        actorRole: ctx.activeRole,
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        action: input.state === "finalized" ? "attendance.finalize" : "attendance.save_draft",
        resourceType: "attendanceSession",
        resourceId: session._id.toString(),
        outcome: "success",
        requestId,
        metadata: { localDate: input.localDate },
      });

      return jsonOk(
        { sessionId: session._id.toString(), state: session.state, revision: session.revision },
        200,
        requestId
      );
    });
  } catch (err) {
    return jsonError(err, requestId);
  }
}
