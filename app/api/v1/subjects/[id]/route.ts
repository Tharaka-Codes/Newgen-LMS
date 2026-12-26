import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound } from "@/core/errors";
import { assertTrustedOrigin } from "@/core/csrf";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireCenterScope } from "@/core/auth";
import { subjectInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { normalizeCode } from "@/lib/format";
import { ClassModel, Subject } from "@/modules/learning/models";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const subject = await Subject.findOne({
      _id: toObjectId(id),
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
    });
    if (!subject) throw notFound();

    const isAdmin = ["owner", "branch_admin"].includes(ctx.activeRole);
    const isOwnTeacher =
      ctx.activeRole === "teacher" &&
      subject.ownerTeacherId?.toString() === ctx.userId;
    if (!isAdmin && !isOwnTeacher) {
      throw forbidden("Only center administrators or the subject creator can edit this subject.");
    }

    if (!isAdmin) {
      // Do not allow a teacher to edit a subject used by other teachers' classes
      const usedByOthers = await ClassModel.exists({
        subjectId: subject._id,
        teacherOwnerId: { $ne: ctx.userObjectId },
      });
      if (usedByOthers) {
        throw conflict("This subject is shared with other classes. Ask an administrator to edit it.");
      }
    }

    const input = await parseJsonBody(request, subjectInputSchema);
    if (await ClassModel.exists({ subjectId: subject._id, status: "active", grade: { $nin: input.grades } })) {
      throw conflict("Keep the grades used by active classes.");
    }
    subject.name = input.name;
    subject.code = input.code.trim();
    subject.normalizedCode = normalizeCode(input.code);
    subject.grades = input.grades;
    subject.description = input.description || "";
    await subject.save();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "subject.update",
      resourceType: "subject",
      resourceId: subject._id.toString(),
      outcome: "success",
      requestId,
    });

    return jsonOk({ id: subject._id.toString(), name: subject.name }, 200, requestId);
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
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const subject = await Subject.findOne({
      _id: toObjectId(id),
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
    });
    if (!subject) throw notFound();

    const isAdmin = ["owner", "branch_admin"].includes(ctx.activeRole);
    const isOwnTeacher =
      ctx.activeRole === "teacher" &&
      subject.ownerTeacherId?.toString() === ctx.userId;
    if (!isAdmin && !isOwnTeacher) throw forbidden();

    const classCount = await ClassModel.countDocuments({
      subjectId: subject._id,
      status: "active",
    });
    if (classCount > 0) {
      throw conflict("Cannot delete a subject that still has active classes.");
    }

    subject.status = "archived";
    await subject.save();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "subject.archive",
      resourceType: "subject",
      resourceId: subject._id.toString(),
      outcome: "success",
      requestId,
    });

    return jsonOk({ deleted: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
