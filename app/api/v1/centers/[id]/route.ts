import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound } from "@/core/errors";
import { assertTrustedOrigin } from "@/core/csrf";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireAuth } from "@/core/auth";
import { createCenterSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { Center } from "@/modules/organizations/models";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    if (ctx.activeRole !== "owner" || !ctx.organizationObjectId) {
      throw forbidden("Only the organization owner can edit centers.");
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const center = await Center.findOne({
      _id: toObjectId(id),
      organizationId: ctx.organizationObjectId,
    });
    if (!center) throw notFound();

    const input = await parseJsonBody(request, createCenterSchema);
    center.name = input.name;
    center.timezone = input.timezone;
    center.address = input.address || "";
    center.phone = input.phone || "";
    await center.save();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: center._id,
      action: "center.update",
      resourceType: "center",
      resourceId: center._id.toString(),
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
    const ctx = await requireAuth();
    if (ctx.activeRole !== "owner" || !ctx.organizationObjectId) {
      throw forbidden("Only the organization owner can delete centers.");
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const center = await Center.findOne({
      _id: toObjectId(id),
      organizationId: ctx.organizationObjectId,
    });
    if (!center) throw notFound();
    if (center.isMain) {
      throw conflict("The main center cannot be deleted.");
    }

    center.status = "archived";
    await center.save();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: center._id,
      action: "center.archive",
      resourceType: "center",
      resourceId: center._id.toString(),
      outcome: "success",
      requestId,
    });

    return jsonOk({ deleted: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
