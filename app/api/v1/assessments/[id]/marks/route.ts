import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound, validationError } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { buildTeacherScopeFilter, hasStaffGrant, requireCenterScope } from "@/core/auth";
import { marksSaveSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { Enrollment } from "@/modules/learning/models";
import { Assessment, AssessmentSession, Mark } from "@/modules/assessments/models";
import { computePercentage, resolveGradeLabel } from "@/modules/reporting/calculations";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const filter: Record<string, unknown> = {
      _id: toObjectId(id),
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      state: { $ne: "archived" },
    };
    if (ctx.activeRole === "teacher") {
      Object.assign(filter, buildTeacherScopeFilter(ctx));
    }

    const assessment = await Assessment.findOne(filter);
    if (!assessment) throw notFound();

    if (ctx.activeRole === "staff") {
      const ok = await hasStaffGrant({
        ctx,
        targetType: "assessment",
        targetId: assessment._id.toString(),
        action: "enter_marks",
      });
      if (!ok) throw forbidden("You do not have permission to enter marks for this test.");
    } else if (!["teacher", "owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden();
    }

    const input = await parseJsonBody(request, marksSaveSchema);
    const sitting = await AssessmentSession.findOne({
      assessmentId: assessment._id,
      ...(input.assessmentSessionId ? { _id: toObjectId(input.assessmentSessionId) } : {}),
    });
    if (!sitting) throw notFound("Assessment sitting not found.");

    if (
      typeof input.expectedRevision === "number" &&
      input.expectedRevision > 0 &&
      sitting.revision !== input.expectedRevision
    ) {
      throw conflict("Marks were updated by someone else. Please reload and try again.");
    }

    // Verify ALL submitted studentIds belong to this exact class/teacher BEFORE committing any write (no partial writes!)
    const activeEnrollments = await Enrollment.find({
      classId: assessment.classId,
      teacherOwnerId: assessment.teacherOwnerId,
      status: "active",
    })
      .select("studentId")
      .lean();
    const allowedStudentIds = new Set(activeEnrollments.map((e) => e.studentId.toString()));

    const fieldErrors: Record<string, string> = {};
    for (let i = 0; i < input.entries.length; i++) {
      const e = input.entries[i];
      if (!allowedStudentIds.has(e.studentId)) {
        throw forbidden("One or more students do not belong to this class.");
      }
      if (e.resultState === "scored") {
        if (e.score === null || e.score === undefined || Number.isNaN(e.score)) {
          fieldErrors[`entries.${i}.score`] = `Enter 0 to ${assessment.maxMarks}`;
        } else if (e.score < 0 || e.score > assessment.maxMarks) {
          fieldErrors[`entries.${i}.score`] = `Enter 0 to ${assessment.maxMarks}`;
        }
      }
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw validationError(fieldErrors);
    }

    for (const e of input.entries) {
      const score = e.resultState === "scored" ? e.score : null;
      const pct = computePercentage(score, assessment.maxMarks);
      const gradeLabel = resolveGradeLabel(pct, assessment.gradingScale);
      await Mark.updateOne(
        {
          assessmentSessionId: sitting._id,
          studentId: toObjectId(e.studentId),
        },
        {
          $set: {
            organizationId: assessment.organizationId,
            centerId: assessment.centerId,
            teacherOwnerId: assessment.teacherOwnerId,
            classId: assessment.classId,
            assessmentId: assessment._id,
            score,
            resultState: e.resultState,
            maxMarksSnapshot: assessment.maxMarks,
            gradeLabelSnapshot: gradeLabel,
            remarks: e.remarks ?? "",
            enteredBy: ctx.userObjectId,
            ...(input.correctionReason ? { correctionReason: input.correctionReason } : {}),
          },
          $inc: { revision: 1 },
        },
        { upsert: true }
      );
    }

    const nextState = assessment.state === "published" ? "published" : "draft";
    sitting.state = nextState;
    sitting.revision += 1;
    await sitting.save();

    assessment.state = nextState;
    assessment.revision += 1;
    await assessment.save();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "marks.save",
      resourceType: "assessment",
      resourceId: assessment._id.toString(),
      outcome: "success",
      requestId,
      metadata: { count: input.entries.length, state: nextState },
    });

    return jsonOk({ saved: input.entries.length, revision: sitting.revision }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
