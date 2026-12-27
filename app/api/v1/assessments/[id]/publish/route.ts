import { canScore, testRegister } from "@/modules/assessments/register";
import { academicWrite, checkMarksWindow } from "@/core/academic";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound } from "@/core/errors";
import { z } from "zod";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { buildTeacherScopeFilter, requireCenterScope } from "@/core/auth";
import { recordAudit } from "@/core/audit";
import { Announcement } from "@/modules/notices/models";
import { Assessment, AssessmentSession, Mark } from "@/modules/assessments/models";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const input = await parseJsonBody(request, z.object({
      expectedRevision: z.number().int().positive(),
      createNotice: z.boolean().default(false),
    }));
    const ctx = await requireCenterScope();
    if (ctx.activeRole !== "teacher") {
      throw forbidden("Only the class teacher can publish marks.");
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    return await academicWrite(async () => {
      const assessment = await Assessment.findOne({
        _id: toObjectId(id),
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        state: { $ne: "archived" },
        ...(ctx.activeRole === "teacher" ? buildTeacherScopeFilter(ctx) : {}),
      });
      if (!assessment) throw notFound();

      checkMarksWindow(assessment);
      const sitting = await AssessmentSession.findOne({ assessmentId: assessment._id }).sort({
        attempt: -1,
      });
      if (!sitting) throw notFound("Assessment sitting not found.");

      if (sitting.publishedAt || sitting.state === "published") throw conflict("Published marks are locked.");
      if (sitting.revision !== input.expectedRevision) throw conflict("Marks changed. Reload before publishing.");
      const register = await testRegister(sitting);
      if (!register) throw conflict("Finish test attendance before publishing.");
      const studentIds = [...register.keys()].map(toObjectId);
      const marks = await Mark.find({
        assessmentSessionId: sitting._id,
        teacherOwnerId: assessment.teacherOwnerId,
      }).lean();
      const markMap = new Map(marks.map((m) => [m.studentId.toString(), m]));

      for (const [studentId, status] of register) {
        const mark = markMap.get(studentId);
        if (canScore(status)) {
          if (mark?.resultState !== "scored" || mark.score == null ||
              mark.score < 0 || mark.score > assessment.maxMarks) {
            throw conflict("Save a score for each present or late student first.");
          }
        } else {
          await Mark.updateOne({ assessmentSessionId: sitting._id, studentId: toObjectId(studentId) },
            { $set: { organizationId: assessment.organizationId, centerId: assessment.centerId,
              classId: assessment.classId, assessmentId: assessment._id, teacherOwnerId: assessment.teacherOwnerId,
              enteredBy: ctx.userObjectId, resultState: status, score: null, gradeLabelSnapshot: "",
              maxMarksSnapshot: assessment.maxMarks } }, { upsert: true });
        }
      }
      const now = new Date();
      await Mark.updateMany(
        {
          assessmentSessionId: sitting._id,
          studentId: { $in: studentIds },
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

      if (input.createNotice) {
        await Announcement.create({
          organizationId: assessment.organizationId,
          centerId: assessment.centerId,
          classId: assessment.classId,
          teacherOwnerId: assessment.teacherOwnerId,
          authorId: ctx.userObjectId,
          scope: "class",
          audience: ["student"],
          resultAssessmentId: assessment._id,
          recipientStudentIds: studentIds,
          title: "Results published",
          body: `Results for “${assessment.title}” are now available.`,
          state: "published",
          publishedAt: now,
        });
      }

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
        metadata: { studentCount: studentIds.length, noticeCreated: input.createNotice },
      });

      return jsonOk({ published: true, publishedAt: now, noticeCreated: input.createNotice }, 200, requestId);
    });
  } catch (err) {
    return jsonError(err, requestId);
  }
}
