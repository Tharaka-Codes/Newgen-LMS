import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound } from "@/core/errors";
import { assertTrustedOrigin } from "@/core/csrf";
import { jsonError, jsonOk } from "@/core/http";
import { buildTeacherScopeFilter, requireCenterScope } from "@/core/auth";
import { recordAudit } from "@/core/audit";
import { Enrollment } from "@/modules/learning/models";
import { Assessment, AssessmentSession, Mark } from "@/modules/assessments/models";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    assertTrustedOrigin(request);
    const ctx = await requireCenterScope();
    if (!["teacher", "owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden("Only the class teacher or authorized oversight can publish marks.");
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const assessment = await Assessment.findOne({
      _id: toObjectId(id),
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      state: { $ne: "archived" },
      ...(ctx.activeRole === "teacher" ? buildTeacherScopeFilter(ctx) : {}),
    });
    if (!assessment) throw notFound();

    const sitting = await AssessmentSession.findOne({ assessmentId: assessment._id }).sort({
      attempt: -1,
    });
    if (!sitting) throw notFound("Assessment sitting not found.");

    const activeEnrollments = await Enrollment.find({
      classId: assessment.classId,
      teacherOwnerId: assessment.teacherOwnerId,
      status: "active",
    })
      .select("studentId")
      .lean();

    if (activeEnrollments.length === 0) {
      throw conflict("Enroll at least one student before publishing results.");
    }

    const marks = await Mark.find({
      assessmentSessionId: sitting._id,
      teacherOwnerId: assessment.teacherOwnerId,
    }).lean();
    const markMap = new Map(marks.map((m) => [m.studentId.toString(), m]));

    const unresolved = activeEnrollments.filter((e) => {
      const m = markMap.get(e.studentId.toString());
      return !m || m.resultState === "unmarked";
    });

    if (unresolved.length > 0) {
      throw conflict(
        `${unresolved.length} student${unresolved.length === 1 ? " is" : "s are"} still unmarked. Enter a score, Absent, or Excused for everyone before publishing.`
      );
    }

    const now = new Date();
    await Mark.updateMany(
      {
        assessmentSessionId: sitting._id,
        teacherOwnerId: assessment.teacherOwnerId,
      },
      { $set: { publishedAt: now } }
    );

    sitting.state = "published";
    sitting.publishedAt = now;
    sitting.revision += 1;
    await sitting.save();

    assessment.state = "published";
    assessment.publishedAt = now;
    assessment.revision += 1;
    await assessment.save();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "marks.publish",
      resourceType: "assessment",
      resourceId: assessment._id.toString(),
      outcome: "success",
      requestId,
      metadata: { studentCount: activeEnrollments.length },
    });

    return jsonOk({ published: true, publishedAt: now }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
