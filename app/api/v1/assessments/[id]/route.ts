import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound } from "@/core/errors";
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
      action: "view",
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
    const ctx = await requireCenterScope();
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
            state: assessment.state,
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

    const enrollments = await Enrollment.find({
      classId: assessment.classId,
      teacherOwnerId: assessment.teacherOwnerId,
      status: "active",
    }).lean();

    const studentIds = enrollments.map((e) => e.studentId);
    const [profiles, marks] = await Promise.all([
      StudentProfile.find({ _id: { $in: studentIds } }).lean(),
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
        const m = markMap.get(p._id.toString());
        return {
          studentId: p._id.toString(),
          displayName: u?.displayName ?? "Student",
          admissionNumber: p.admissionNumber,
          resultState: m?.resultState ?? "unmarked",
          score: m?.score ?? null,
          percentage: m ? computePercentage(m.score, m.maxMarksSnapshot) : null,
          grade: m?.gradeLabelSnapshot ?? "",
          remarks: m?.remarks ?? "",
          publishedAt: m?.publishedAt ?? null,
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    return jsonOk(
      {
        assessment: {
          id: assessment._id.toString(),
          slug: assessment.slug,
          sessionId: sitting?._id.toString() ?? null,
          title: assessment.title,
          type: assessment.type,
          classId: assessment.classId.toString(),
          classTitle: cls?.title ?? "Class",
          localDate: assessment.localDate,
          maxMarks: assessment.maxMarks,
          state: assessment.state,
          publishedAt: assessment.publishedAt ?? null,
          revision: assessment.revision,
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
    if (!["teacher", "owner", "branch_admin"].includes(ctx.activeRole)) throw forbidden();
    const { id } = await context.params;
    await connectDB();
    const assessment = await findAuthorizedAssessment(ctx, id);
    if (!assessment) throw notFound();

    const input = await parseJsonBody(request, assessmentInputSchema);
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
          scheduledAt: new Date(`${input.localDate}T09:00:00.000Z`),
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
    if (!["teacher", "owner", "branch_admin"].includes(ctx.activeRole)) throw forbidden();
    const { id } = await context.params;
    await connectDB();
    const assessment = await findAuthorizedAssessment(ctx, id);
    if (!assessment) throw notFound();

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
  } catch (err) {
    return jsonError(err, requestId);
  }
}
