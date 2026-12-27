import { checkTeacherSubject } from "@/modules/learning/access";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound, validationError } from "@/core/errors";
import { assertTrustedOrigin } from "@/core/csrf";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { buildTeacherScopeFilter, hasStaffGrant, requireCenterScope } from "@/core/auth";
import { classInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { ClassModel, Enrollment, Subject } from "@/modules/learning/models";
import { StudentProfile, User } from "@/modules/users/models";

async function findAuthorizedClass(ctx: Awaited<ReturnType<typeof requireCenterScope>>, idOrSlug: string) {
  const query: Record<string, unknown> = {
    organizationId: ctx.organizationObjectId,
    centerId: ctx.centerObjectId,
    status: "active",
  };
  if (isValidObjectId(idOrSlug)) {
    query._id = toObjectId(idOrSlug);
  } else {
    query.slug = idOrSlug.toLowerCase();
  }

  if (ctx.activeRole === "teacher") {
    Object.assign(query, buildTeacherScopeFilter(ctx));
  }

  const cls = await ClassModel.findOne(query).lean();
  if (!cls) return null;

  if (ctx.activeRole === "staff") {
    const allowed = await hasStaffGrant({
      ctx,
      targetType: "class",
      targetId: cls._id.toString(),
      action: "view",
    });
    if (!allowed) return null;
  }

  if (ctx.activeRole === "student") {
    if (!ctx.studentProfileId) return null;
    const enrolled = await Enrollment.exists({
      classId: cls._id,
      studentId: toObjectId(ctx.studentProfileId),
      status: "active",
    });
    if (!enrolled) return null;
  }

  return cls;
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

    const cls = await findAuthorizedClass(ctx, id);
    if (!cls) throw notFound(); // Uniform 404 for inaccessible or nonexistent class

    const [teacher, subject, enrollments] = await Promise.all([
      User.findById(cls.teacherOwnerId).select("displayName").lean(),
      Subject.findById(cls.subjectId).select("name code").lean(),
      ctx.activeRole !== "teacher"
        ? Promise.resolve([])
        : Enrollment.find({
            classId: cls._id,
            status: "active",
            ...(ctx.activeRole === "teacher" ? { teacherOwnerId: ctx.userObjectId } : {}),
          }).sort({ joinedAt: -1, createdAt: -1, _id: -1 }).lean(),
    ]);

    const studentIds = enrollments.map((e) => e.studentId);
    const profiles =
      studentIds.length > 0
        ? await StudentProfile.find({ _id: { $in: studentIds } }).lean()
        : [];
    const users =
      profiles.length > 0
        ? await User.find({ _id: { $in: profiles.map((p) => p.userId) } })
            .select("displayName login")
            .lean()
        : [];
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const profileMap = new Map(profiles.map((p) => [p._id.toString(), p]));

    return jsonOk(
      {
        class: {
          id: cls._id.toString(),
          slug: cls.slug,
          title: cls.title,
          teacherName: teacher?.displayName ?? "Teacher",
          subjectId: cls.subjectId.toString(),
          subjectName: subject?.name ?? "Subject",
          grade: cls.grade,
          term: cls.term,
          room: cls.room ?? "",
          schedule: cls.schedule,
          rankingsEnabled: cls.rankingsEnabled,
          revision: cls.revision,
        },
        roster: enrollments.map((e) => {
          const p = profileMap.get(e.studentId.toString());
          const u = p ? userMap.get(p.userId.toString()) : null;
          return {
            enrollmentId: e._id.toString(),
            studentId: e.studentId.toString(),
            displayName: u?.displayName ?? "Student",
            login: u?.login ?? "",
            admissionNumber: p?.admissionNumber ?? "",
            grade: p?.grade ?? cls.grade,
            joinedAt: e.joinedAt,
          };
        }),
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
    if (ctx.activeRole !== "teacher") {
      throw forbidden();
    }
    const { id } = await context.params;
    await connectDB();
    const cls = await findAuthorizedClass(ctx, id);
    if (!cls) throw notFound();

    const input = await parseJsonBody(request, classInputSchema);

    await checkTeacherSubject(ctx, input.subjectId);
    const subject = await Subject.findOne({
      _id: toObjectId(input.subjectId), organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId, status: "active",
    }).lean();
    if (!subject) throw notFound("Subject not found in this center.");
    if (!subject.grades.includes(input.grade)) {
      const message = `${subject.name} is not available for Grade ${input.grade}.`;
      throw validationError({ grade: message }, message);
    }

    if (input.grade !== cls.grade && await Enrollment.exists({ classId: cls._id, status: "active" })) {
      throw validationError({ grade: "Remove enrolled students before changing grade." });
    }

    // Never allow teachers to reassign teacherOwnerId or reparent to another center
    await ClassModel.updateOne(
      {
        _id: cls._id,
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        ...(ctx.activeRole === "teacher" ? { teacherOwnerId: ctx.userObjectId } : {}),
      },
      {
        $set: {
          title: input.title,
          subjectId: toObjectId(input.subjectId),
          grade: input.grade,
          term: input.term,
          room: input.room || "",
          rankingsEnabled: input.rankingsEnabled,
          schedule: input.schedule,
        },
        $inc: { revision: 1 },
      }
    );

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "class.update",
      resourceType: "class",
      resourceId: cls._id.toString(),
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
    if (ctx.activeRole !== "teacher") {
      throw forbidden();
    }
    const { id } = await context.params;
    await connectDB();
    const cls = await findAuthorizedClass(ctx, id);
    if (!cls) throw notFound();

    await ClassModel.updateOne(
      {
        _id: cls._id,
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        ...(ctx.activeRole === "teacher" ? { teacherOwnerId: ctx.userObjectId } : {}),
      },
      { $set: { status: "archived" }, $inc: { revision: 1 } }
    );

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "class.archive",
      resourceType: "class",
      resourceId: cls._id.toString(),
      outcome: "success",
      requestId,
    });

    return jsonOk({ deleted: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
