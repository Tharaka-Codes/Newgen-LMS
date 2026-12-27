import { AttendanceSession } from "@/modules/attendance/models";
import { canScore, testRegister } from "@/modules/assessments/register";
import { academicWrite, scheduledInstant, localTimeAt } from "@/core/academic";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound, conflict } from "@/core/errors";
import { assertTrustedOrigin } from "@/core/csrf";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { buildTeacherScopeFilter, hasStaffGrant, requireCenterScope } from "@/core/auth";
import { assessmentInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { ClassModel, Enrollment } from "@/modules/learning/models";
import { Assessment, AssessmentSession, Mark } from "@/modules/assessments/models";
import { computePercentage } from "@/modules/reporting/calculations";
import { StudentProfile, User } from "@/modules/users/models";

async function findAuthorizedAssessment(
  ctx: Awaited<ReturnType<typeof requireCenterScope>>,
  idOrSlug: string
) {
  const filter: Record<string, unknown> = {
    organizationId: ctx.organizationObjectId,
    centerId: ctx.centerObjectId,
    state: { $ne: "archived" },
  };
  if (isValidObjectId(idOrSlug)) {
    filter._id = toObjectId(idOrSlug);
  } else {
    filter.slug = idOrSlug.toLowerCase();
  }
  if (ctx.activeRole === "teacher") {
    Object.assign(filter, buildTeacherScopeFilter(ctx));
  }
  const assessment = await Assessment.findOne(filter).lean();
  if (!assessment) return null;

  if (ctx.activeRole === "staff") {
    const allowed = await hasStaffGrant({
      ctx,
      targetType: "assessment",
      targetId: assessment._id.toString(),
      action: "enter_marks",
    });
    if (!allowed) return null;
  }

  if (ctx.activeRole === "student") {
    if (!ctx.studentProfileId) return null;
    const enrolled = await Enrollment.exists({
      classId: assessment.classId,
      studentId: toObjectId(ctx.studentProfileId),
      status: "active",
    });
    if (!enrolled) return null;
  }

  return assessment;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope(false);
    const { id } = await context.params;
    await connectDB();

    const assessment = await findAuthorizedAssessment(ctx, id);
    if (!assessment) throw notFound();

    const [cls, sitting] = await Promise.all([
      ClassModel.findById(assessment.classId).select("title slug rankingsEnabled").lean(),
      AssessmentSession.findOne({ assessmentId: assessment._id }).sort({ attempt: -1 }).lean(),
    ]);

    if (ctx.activeRole === "student") {
      const ownMark =
        sitting && ctx.studentProfileId
          ? await Mark.findOne({
              assessmentSessionId: sitting._id,
              studentId: toObjectId(ctx.studentProfileId),
              publishedAt: { $ne: null },
            }).lean()
          : null;

      return jsonOk(
        {
          assessment: {
            id: assessment._id.toString(),
            slug: assessment.slug,
            title: assessment.title,
            type: assessment.type,
            classId: assessment.classId.toString(),
            classTitle: cls?.title ?? "Class",
            localDate: assessment.localDate,
            maxMarks: assessment.maxMarks,
            state: assessment.state === "published" ? "published" : "scheduled",
            publishedAt: assessment.publishedAt ?? null,
          },
          ownResult: ownMark
            ? {
                score: ownMark.score,
                resultState: ownMark.resultState,
                maxMarks: ownMark.maxMarksSnapshot,
                percentage: computePercentage(ownMark.score, ownMark.maxMarksSnapshot),
                grade: ownMark.gradeLabelSnapshot ?? "",
                remarks: ownMark.remarks ?? "",
              }
            : null,
        },
        200,
        requestId
      );
    }

    const register = sitting && !assessment.publishedAt ? await testRegister(sitting) : null;
    const canTakeAttendance = ctx.activeRole === "teacher" || (ctx.activeRole === "staff" &&
      await hasStaffGrant({ ctx, targetType: "assessment", targetId: String(assessment._id), action: "attendance" }));
    const enrollments = await Enrollment.find({
      classId: assessment.classId,
      teacherOwnerId: assessment.teacherOwnerId,
      status: "active",
    }).lean();

    const studentIds = register ? [...register.keys()].map(toObjectId) :
      sitting && assessment.publishedAt ? await Mark.distinct("studentId", {
        assessmentSessionId: sitting._id, publishedAt: { $ne: null },
      }) : enrollments.map((e) => e.studentId);
    const [profiles, marks] = await Promise.all([
      StudentProfile.find({ _id: { $in: studentIds } }).sort({ createdAt: -1, _id: -1 }).lean(),
      sitting
        ? Mark.find({
            assessmentSessionId: sitting._id,
            teacherOwnerId: assessment.teacherOwnerId,
          }).lean()
        : Promise.resolve([]),
    ]);
    const users = await User.find({ _id: { $in: profiles.map((p) => p.userId) } })
      .select("displayName login")
      .lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const markMap = new Map(marks.map((m) => [m.studentId.toString(), m]));

    const roster = profiles
      .map((p) => {
        const u = userMap.get(p.userId.toString());
        const status = register?.get(String(p._id));
        const m = assessment.publishedAt || canScore(status) ? markMap.get(String(p._id)) : undefined;
        return {
          studentId: p._id.toString(),
          displayName: u?.displayName ?? "Student",
          admissionNumber: p.admissionNumber,
          attendance: status,
          resultState: status === "absent" || status === "excused" ? status :
            m?.resultState === "scored" || assessment.publishedAt ? m?.resultState ?? "unmarked" : "unmarked",
          score: m?.score ?? null,
          percentage: m ? computePercentage(m.score, m.maxMarksSnapshot) : null,
          grade: m?.gradeLabelSnapshot ?? "",
          remarks: m?.remarks ?? "",
          publishedAt: m?.publishedAt ?? null,
        };
      });

    return jsonOk(
      {
        assessment: {
          id: assessment._id.toString(),
          slug: assessment.slug,
          canPublish: ctx.activeRole === "teacher",
          canExport: ctx.activeRole !== "staff",
          canMarkLater: ["teacher", "staff"].includes(ctx.activeRole) && !assessment.publishedAt && assessment.scheduledAt.getTime() > Date.now(),
          attendanceReady: !!register,
          canTakeAttendance,
          canEdit: !!register && ["teacher", "staff"].includes(ctx.activeRole) && !assessment.publishedAt && assessment.scheduledAt.getTime() <= Date.now(),
          scheduledAt: assessment.scheduledAt,
          localTime: localTimeAt(assessment.scheduledAt, ctx.centerTimezone),
          sessionId: sitting?._id.toString() ?? null,
          title: assessment.title,
          type: assessment.type,
          classId: assessment.classId.toString(),
          classTitle: cls?.title ?? "Class",
          localDate: assessment.localDate,
          maxMarks: assessment.maxMarks,
          state: assessment.state,
          publishedAt: assessment.publishedAt ?? null,
          revision: sitting?.revision,
        },
        roster,
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    if (ctx.activeRole !== "teacher") throw forbidden();
    const { id } = await context.params;
    await connectDB();
    const input = await parseJsonBody(request, assessmentInputSchema);
    return await academicWrite(async () => {
      const assessment = await findAuthorizedAssessment(ctx, id);
      if (!assessment) throw notFound();

      if (assessment.publishedAt || assessment.state === "published") throw conflict("Published results are locked.");
      if (input.classId !== String(assessment.classId)) throw conflict("The class cannot be changed.");
      const sessions = await AssessmentSession.distinct("_id", { assessmentId: assessment._id });
      if (await AttendanceSession.exists({ assessmentSessionId: { $in: sessions } })) throw conflict("Attendance has started. This test cannot be rescheduled.");
      if (assessment.state !== "scheduled") throw conflict("This test already has marks.");
      const scheduledAt = scheduledInstant(input.localDate, input.localTime, ctx.centerTimezone);
      await AssessmentSession.updateMany({ assessmentId: assessment._id }, {
        $set: { startsAt: scheduledAt, localDate: input.localDate, maxMarks: input.maxMarks }, $inc: { revision: 1 }
      });
      await Assessment.updateOne(
        {
          _id: assessment._id,
          organizationId: ctx.organizationObjectId,
          centerId: ctx.centerObjectId,
          ...(ctx.activeRole === "teacher" ? { teacherOwnerId: ctx.userObjectId } : {}),
        },
        {
          $set: {
            title: input.title,
            type: input.type,
            localDate: input.localDate,
            scheduledAt,
            maxMarks: input.maxMarks,
          },
          $inc: { revision: 1 },
        }
      );

      await recordAudit({
        actorUserId: ctx.userObjectId,
        actorRole: ctx.activeRole,
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        action: "assessment.update",
        resourceType: "assessment",
        resourceId: assessment._id.toString(),
        outcome: "success",
        requestId,
      });

      return jsonOk({ updated: true }, 200, requestId);
    });
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    assertTrustedOrigin(request);
    const ctx = await requireCenterScope();
    if (ctx.activeRole !== "teacher") throw forbidden();
    const { id } = await context.params;
    await connectDB();
    return await academicWrite(async () => {
      const assessment = await findAuthorizedAssessment(ctx, id);
      if (!assessment) throw notFound();
      if (assessment.publishedAt || assessment.state === "published") throw conflict("Published results are locked.");

      await Assessment.updateOne(
        {
          _id: assessment._id,
          organizationId: ctx.organizationObjectId,
          centerId: ctx.centerObjectId,
          ...(ctx.activeRole === "teacher" ? { teacherOwnerId: ctx.userObjectId } : {}),
        },
        { $set: { state: "archived" }, $inc: { revision: 1 } }
      );

      await recordAudit({
        actorUserId: ctx.userObjectId,
        actorRole: ctx.activeRole,
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        action: "assessment.archive",
        resourceType: "assessment",
        resourceId: assessment._id.toString(),
        outcome: "success",
        requestId,
      });

      return jsonOk({ deleted: true }, 200, requestId);
    });
  } catch (err) {
    return jsonError(err, requestId);
  }
}
