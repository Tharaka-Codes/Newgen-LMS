import { checkTeacherSubject, gradeStudents } from "@/modules/learning/access";
import { connectDB, toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound, validationError } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import {
  buildTeacherScopeFilter,
  getStaffGrantedTargetIds,
  requireCenterScope,
} from "@/core/auth";
import { classInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { slugify } from "@/lib/format";
import { ClassModel, Enrollment, Subject } from "@/modules/learning/models";
import { academicWrite } from "@/core/academic";
import { User } from "@/modules/users/models";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    await connectDB();

    const url = new URL(request.url);
    const search = (url.searchParams.get("q") || "").trim();

    let scopeFilter: Record<string, unknown> = {
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      status: "active",
    };

    if (ctx.activeRole === "teacher") {
      // Strict teacher isolation: ALWAYS constrain by teacherOwnerId before counts/projection/sort
      scopeFilter = {
        ...buildTeacherScopeFilter(ctx),
        status: "active",
      };
    } else if (ctx.activeRole === "staff") {
      const grantedClassIds = await getStaffGrantedTargetIds(ctx, "class");
      scopeFilter._id = { $in: grantedClassIds };
    } else if (ctx.activeRole === "student") {
      if (!ctx.studentProfileId) {
        return jsonOk({ classes: [] }, 200, requestId);
      }
      const enrollments = await Enrollment.find({
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        studentId: toObjectId(ctx.studentProfileId),
        status: "active",
      })
        .select("classId")
        .lean();
      scopeFilter._id = { $in: enrollments.map((e) => e.classId) };
    } else if (!["owner", "branch_admin"].includes(ctx.activeRole)) {
      return jsonOk({ classes: [] }, 200, requestId);
    }

    if (search) {
      scopeFilter.title = {
        $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      };
    }

    const classes = await ClassModel.find(scopeFilter)
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    const classIds = classes.map((c) => c._id);
    const subjectIds = Array.from(new Set(classes.map((c) => c.subjectId.toString()))).map(toObjectId);
    const [teachers, subjects, counts] = await Promise.all([
      User.find({ _id: { $in: classes.map(c => c.teacherOwnerId) } }).select("displayName").lean(),
      Subject.find({ _id: { $in: subjectIds } }).select("_id name code").lean(),
      Enrollment.aggregate([
        {
          $match: {
            classId: { $in: classIds },
            status: "active",
            ...(ctx.activeRole === "teacher" ? { teacherOwnerId: ctx.userObjectId } : {}),
          },
        },
        { $group: { _id: "$classId", count: { $sum: 1 } } },
      ]),
    ]);

    const teacherMap = new Map(teachers.map(t => [String(t._id), t.displayName]));
    const subjectMap = new Map(subjects.map((s) => [s._id.toString(), s]));
    const countMap = new Map(counts.map((c: { _id: { toString(): string }; count: number }) => [c._id.toString(), c.count]));

    return jsonOk(
      {
        classes: classes.map((c) => ({
          id: c._id.toString(),
          slug: c.slug,
          title: c.title,
          teacherName: teacherMap.get(String(c.teacherOwnerId)) ?? "Teacher",
          subjectId: c.subjectId.toString(),
          subjectName: subjectMap.get(c.subjectId.toString())?.name ?? "Subject",
          grade: c.grade,
          term: c.term,
          room: c.room ?? "",
          schedule: c.schedule,
          rankingsEnabled: c.rankingsEnabled,
          studentCount: countMap.get(c._id.toString()) ?? 0,
          revision: c.revision,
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
      throw forbidden("You cannot create classes.");
    }

    await connectDB();
    const input = await parseJsonBody(request, classInputSchema);

    return await academicWrite(async () => {
      await checkTeacherSubject(ctx, input.subjectId);
      // Verify subject belongs to the exact same organization and center
      const subject = await Subject.findOne({
        _id: toObjectId(input.subjectId),
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        status: "active",
      }).lean();
      if (!subject) throw notFound("Subject not found in this center.");
      if (!subject.grades.includes(input.grade)) {
        const message = `${subject.name} is not available for Grade ${input.grade}.`;
        throw validationError({ grade: message }, message);
      }

      const teacherOwnerId = ctx.userObjectId;

      const created = await ClassModel.create({
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        subjectId: subject._id,
        teacherOwnerId,
        title: input.title,
        slug: slugify(input.title, true),
        grade: input.grade,
        term: input.term,
        room: input.room || "",
        rankingsEnabled: input.rankingsEnabled,
        schedule: input.schedule,
        status: "active",
        createdBy: ctx.userObjectId,
        revision: 1,
      });

      const students = input.enrollGrade ? await gradeStudents(ctx, input.grade) : [];
      if (students.length) await Enrollment.insertMany(students.map(student => ({
        ...buildTeacherScopeFilter(ctx), classId: created._id, studentId: student._id,
        joinedAt: new Date(), status: "active", createdBy: ctx.userObjectId,
      })));
      await recordAudit({
        metadata: { enrolledCount: students.length },
        actorUserId: ctx.userObjectId,
        actorRole: ctx.activeRole,
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        action: "class.create",
        resourceType: "class",
        resourceId: created._id.toString(),
        outcome: "success",
        requestId,
      });

      return jsonOk(
        {
          enrolledCount: students.length,
          id: created._id.toString(),
          slug: created.slug,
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
