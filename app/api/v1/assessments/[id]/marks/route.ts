import { canScore, testRegister } from "@/modules/assessments/register";
import { academicWrite, checkMarksWindow } from "@/core/academic";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound, validationError } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { buildTeacherScopeFilter, hasStaffGrant, requireCenterScope } from "@/core/auth";
import { marksSaveSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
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

    const input = await parseJsonBody(request, marksSaveSchema);
    return await academicWrite(async () => {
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
      } else if (ctx.activeRole !== "teacher") {
        throw forbidden();
      }

      checkMarksWindow(assessment);
      if (input.assessmentId !== id || !input.entries.length || new Set(input.entries.map(e => e.studentId)).size !== input.entries.length) throw conflict("Check the selected test and students.");
      const sitting = await AssessmentSession.findOne({
        assessmentId: assessment._id,
      }).sort({ attempt: -1 });
      if (input.assessmentSessionId && input.assessmentSessionId !== String(sitting?._id)) throw conflict("Reload this test.");
      if (!sitting) throw notFound("Assessment sitting not found.");

      if (sitting.publishedAt || sitting.state === "published") throw conflict("Published marks are locked.");
      if (sitting.revision !== input.expectedRevision) {
        throw conflict("Marks were updated by someone else. Please reload and try again.");
      }

      const register = await testRegister(sitting);
      if (!register) throw conflict("Finish test attendance before entering marks.");
      const fieldErrors: Record<string, string> = {};
      for (let i = 0; i < input.entries.length; i++) {
        const e = input.entries[i];
        if (!register.has(e.studentId)) {
          throw forbidden("One or more students do not belong to this class.");
        }
        const status = register.get(e.studentId);
        if (!canScore(status)) {
          if (e.score != null || e.resultState !== status) throw conflict("Only present or late students can receive marks.");
        } else if (e.resultState === "absent" || e.resultState === "excused") {
          throw conflict("Use the status from attendance.");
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

      const nextState = "draft";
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
    });
  } catch (err) {
    return jsonError(err, requestId);
  }
}
