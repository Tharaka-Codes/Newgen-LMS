import { connectDB } from "@/core/db";
import { createRequestId, forbidden } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireCenterScope } from "@/core/auth";
import { subjectInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { normalizeCode } from "@/lib/format";
import { Subject } from "@/modules/learning/models";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    await connectDB();

    const url = new URL(request.url);
    const search = (url.searchParams.get("q") || "").trim();

    const filter: Record<string, unknown> = {
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      status: "active",
    };

    if (search) {
      filter.$or = [
        { name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
        { code: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
      ];
    }

    // Shared subject catalog returns ONLY name/code/grades/description — never other teachers' usage/counts
    const subjects = await Subject.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .select("_id name code grades description status ownerTeacherId")
      .lean();

    return jsonOk(
      {
        subjects: subjects.map((s) => ({
          id: s._id.toString(),
          name: s.name,
          code: s.code,
          grades: s.grades,
          description: s.description ?? "",
          canEdit:
            ["owner", "branch_admin"].includes(ctx.activeRole) ||
            (ctx.activeRole === "teacher" &&
              s.ownerTeacherId?.toString() === ctx.userId),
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
    if (!["owner", "branch_admin", "teacher"].includes(ctx.activeRole)) {
      throw forbidden("You cannot create subjects.");
    }

    await connectDB();
    const input = await parseJsonBody(request, subjectInputSchema);
    const code = input.code.trim();
    const normalizedCode = normalizeCode(code);

    const subject = await Subject.create({
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      name: input.name,
      code,
      normalizedCode,
      grades: input.grades,
      description: input.description || "",
      status: "active",
      createdBy: ctx.userObjectId,
      ownerTeacherId: ctx.activeRole === "teacher" ? ctx.userObjectId : null,
    });

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "subject.create",
      resourceType: "subject",
      resourceId: subject._id.toString(),
      outcome: "success",
      requestId,
    });

    return jsonOk(
      {
        id: subject._id.toString(),
        name: subject.name,
        code: subject.code,
        grades: subject.grades,
        description: subject.description ?? "",
      },
      201,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
