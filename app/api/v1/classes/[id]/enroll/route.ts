import { z } from "zod";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound } from "@/core/errors";
import { assertTrustedOrigin } from "@/core/csrf";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { buildTeacherScopeFilter, requireCenterScope } from "@/core/auth";
import { objectIdSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { ClassModel, Enrollment } from "@/modules/learning/models";
import { CenterAssignment, StudentProfile } from "@/modules/users/models";

const enrollSchema = z
  .object({
    studentId: objectIdSchema.optional(),
    studentIds: z.array(objectIdSchema).min(1).max(200).optional(),
  })
  .refine((d) => Boolean(d.studentId || (d.studentIds && d.studentIds.length > 0)), {
    message: "Select at least one student to enroll.",
  });

export async function POST(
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
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const classQuery = {
      _id: toObjectId(id),
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      status: "active" as const,
      ...(ctx.activeRole === "teacher" ? buildTeacherScopeFilter(ctx) : {}),
    };
    const cls = await ClassModel.findOne(classQuery).lean();
    if (!cls) throw notFound();

    const input = await parseJsonBody(request, enrollSchema);
    const requestedIds = Array.from(
      new Set([...(input.studentIds ?? []), ...(input.studentId ? [input.studentId] : [])])
    );

    // Verify all requested students belong to this exact organization
    const validStudents = await StudentProfile.find({
      userId: { $in: await CenterAssignment.distinct("userId", {
        organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId, role: "student", status: "active",
      }) },
      grade: cls.grade,
      _id: { $in: requestedIds.map(toObjectId) },
      organizationId: ctx.organizationObjectId,
      status: "active",
    })
      .select("_id")
      .lean();

    if (validStudents.length !== requestedIds.length) {
      throw notFound("Choose students in this center and grade.");
    }

    const existing = await Enrollment.find({
      classId: cls._id,
      studentId: { $in: validStudents.map((s) => s._id) },
      status: "active",
    })
      .select("studentId")
      .lean();
    const existingSet = new Set(existing.map((e) => e.studentId.toString()));

    const toEnroll = validStudents.filter((s) => !existingSet.has(s._id.toString()));

    // Preserve 409 for single-student duplicate attempts
    if (requestedIds.length === 1 && toEnroll.length === 0) {
      throw conflict("Student is already enrolled in this class.");
    }

    const now = new Date();
    let enrolledCount = 0;
    if (toEnroll.length > 0) {
      await Enrollment.insertMany(
        toEnroll.map((s) => ({
          organizationId: cls.organizationId,
          centerId: cls.centerId,
          classId: cls._id,
          teacherOwnerId: cls.teacherOwnerId,
          studentId: s._id,
          joinedAt: now,
          status: "active",
          createdBy: ctx.userObjectId,
        }))
      );
      enrolledCount = toEnroll.length;
    }

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: enrolledCount > 1 ? "enrollment.bulk_create" : "enrollment.create",
      resourceType: "enrollment",
      resourceId: cls._id.toString(),
      outcome: "success",
      requestId,
      metadata: {
        enrolledCount,
        skippedCount: requestedIds.length - enrolledCount,
      },
    });

    return jsonOk(
      {
        enrolledCount,
        skippedCount: requestedIds.length - enrolledCount,
      },
      201,
      requestId
    );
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
    const url = new URL(request.url);
    const studentId = url.searchParams.get("studentId") || "";
    if (!isValidObjectId(id) || !isValidObjectId(studentId)) throw notFound();

    await connectDB();
    const res = await Enrollment.updateOne(
      {
        classId: toObjectId(id),
        studentId: toObjectId(studentId),
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        status: "active",
        ...(ctx.activeRole === "teacher" ? { teacherOwnerId: ctx.userObjectId } : {}),
      },
      { $set: { status: "ended", endedAt: new Date() } }
    );
    if (res.modifiedCount === 0) throw notFound();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "enrollment.end",
      resourceType: "enrollment",
      outcome: "success",
      requestId,
    });

    return jsonOk({ removed: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
