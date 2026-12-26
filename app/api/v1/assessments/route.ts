import { academicWrite, scheduledInstant, localTimeAt } from "@/core/academic";
import { connectDB, toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import {
  buildTeacherScopeFilter,
  getStaffGrantedTargetIds,
  requireCenterScope,
} from "@/core/auth";
import { assessmentInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { slugify } from "@/lib/format";
import { ClassModel, Enrollment } from "@/modules/learning/models";
import {
  Assessment,
  AssessmentSession,
  DEFAULT_GRADE_BANDS,
} from "@/modules/assessments/models";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    await connectDB();

    const url = new URL(request.url);
    const classId = url.searchParams.get("classId");

    let filter: Record<string, unknown> = {
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      state: { $ne: "archived" },
    };

    if (ctx.activeRole === "teacher") {
      filter = {
        ...buildTeacherScopeFilter(ctx),
        state: { $ne: "archived" },
      };
    } else if (ctx.activeRole === "staff") {
      const grantedIds = await getStaffGrantedTargetIds(ctx, "assessment", url.searchParams.get("action") === "marks" ? "enter_marks" : undefined);
      filter._id = { $in: grantedIds };
    } else if (ctx.activeRole === "student") {
      if (!ctx.studentProfileId) return jsonOk({ assessments: [] }, 200, requestId);
      const enrollments = await Enrollment.find({
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        studentId: toObjectId(ctx.studentProfileId),
        status: "active",
      })
        .select("classId")
        .lean();
      filter.classId = { $in: enrollments.map((e) => e.classId) };
      filter.state = { $ne: "archived" };
    } else if (!["owner", "branch_admin"].includes(ctx.activeRole)) {
      return jsonOk({ assessments: [] }, 200, requestId);
    }

    if (classId && /^[a-fA-F0-9]{24}$/.test(classId)) {
      filter.$and = [{ classId: toObjectId(classId) }];
    }

    const assessments = await Assessment.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    const classIds = Array.from(new Set(assessments.map((a) => a.classId.toString()))).map(toObjectId);
    const classes = await ClassModel.find({ _id: { $in: classIds } })
      .select("_id title slug")
      .lean();
    const classMap = new Map(classes.map((c) => [c._id.toString(), c]));

    const staff = ctx.activeRole === "staff";
    const marks = staff ? await getStaffGrantedTargetIds(ctx, "assessment", "enter_marks") : [];
    const attendance = staff ? await getStaffGrantedTargetIds(ctx, "assessment", "attendance") : [];
    return jsonOk(
      {
        assessments: assessments.map((a) => ({
          id: a._id.toString(),
          slug: a.slug,
          classId: a.classId.toString(),
          classTitle: classMap.get(a.classId.toString())?.title ?? "Class",
          classSlug: classMap.get(a.classId.toString())?.slug ?? "",
          title: a.title,
          type: a.type,
          localDate: a.localDate,
          scheduledAt: a.scheduledAt,
          localTime: localTimeAt(a.scheduledAt, ctx.centerTimezone),
          marksOpen: a.scheduledAt.getTime() <= Date.now(),
          canManage: ctx.activeRole === "teacher",
          canMark: ctx.activeRole === "teacher" || marks.some(id => id.equals(a._id)),
          canAttend: ctx.activeRole === "teacher" || attendance.some(id => id.equals(a._id)),
          maxMarks: a.maxMarks,
          state: ctx.activeRole === "student" && a.state !== "published" ? "scheduled" : a.state,
          publishedAt: a.publishedAt ?? null,
          revision: a.revision,
        })),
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
    if (ctx.activeRole !== "teacher") {
      throw forbidden("You cannot create tests or exams.");
    }

    await connectDB();
    const input = await parseJsonBody(request, assessmentInputSchema);

    return await academicWrite(async () => {
      const cls = await ClassModel.findOne({
        _id: toObjectId(input.classId),
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        status: "active",
        ...(ctx.activeRole === "teacher" ? buildTeacherScopeFilter(ctx) : {}),
      }).lean();
      if (!cls) throw notFound("Class not found.");

      const scheduledAt = scheduledInstant(input.localDate, input.localTime, ctx.centerTimezone);
      const created = await Assessment.create({
        organizationId: cls.organizationId,
        centerId: cls.centerId,
        classId: cls._id,
        teacherOwnerId: cls.teacherOwnerId, // Inherit immutable teacherOwnerId from parent class
        title: input.title,
        type: input.type,
        slug: slugify(input.title, true),
        scheduledAt,
        localDate: input.localDate,
        maxMarks: input.maxMarks,
        state: "scheduled",
        gradingScale: DEFAULT_GRADE_BANDS,
        gradingPolicyVersion: 1,
        createdBy: ctx.userObjectId,
        revision: 1,
      });

      const enrollments = await Enrollment.find({
        classId: cls._id,
        teacherOwnerId: cls.teacherOwnerId,
        status: "active",
      })
        .select("studentId")
        .lean();

      const sitting = await AssessmentSession.create({
        organizationId: cls.organizationId,
        centerId: cls.centerId,
        classId: cls._id,
        assessmentId: created._id,
        teacherOwnerId: cls.teacherOwnerId,
        attempt: 1,
        label: "Main sitting",
        startsAt: scheduledAt,
        localDate: input.localDate,
        maxMarks: input.maxMarks,
        state: "scheduled",
        rosterStudentIds: enrollments.map((e) => e.studentId),
        revision: 1,
      });

      await recordAudit({
        actorUserId: ctx.userObjectId,
        actorRole: ctx.activeRole,
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        action: "assessment.create",
        resourceType: "assessment",
        resourceId: created._id.toString(),
        outcome: "success",
        requestId,
      });

      return jsonOk(
        {
          id: created._id.toString(),
          slug: created.slug,
          sessionId: sitting._id.toString(),
          title: created.title,
        },
        201,
        requestId
      );
    });
  } catch (err) {
    return jsonError(err, requestId);
  }
}
