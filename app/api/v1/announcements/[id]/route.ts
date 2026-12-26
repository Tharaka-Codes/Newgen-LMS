import { z } from "zod";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound } from "@/core/errors";
import { assertTrustedOrigin } from "@/core/csrf";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireAuth } from "@/core/auth";
import { recordAudit } from "@/core/audit";
import { Announcement } from "@/modules/notices/models";

const updateNoticeSchema = z.object({
  title: z.string().trim().min(2, "Enter a title").max(140),
  body: z.string().trim().min(2, "Enter a message").max(4000),
});

function canManageAnnouncement(
  ctx: Awaited<ReturnType<typeof requireAuth>>,
  doc: {
    scope: string;
    organizationId?: { toString(): string } | null;
    centerId?: { toString(): string } | null;
    teacherOwnerId?: { toString(): string } | null;
    authorId: { toString(): string };
  }
): boolean {
  if (doc.scope === "platform") return ctx.platformRole === "super_admin";
  if (
    !ctx.organizationId ||
    doc.organizationId?.toString() !== ctx.organizationId
  ) {
    return false;
  }
  if (ctx.activeRole === "owner") return true;
  if (ctx.activeRole === "branch_admin") {
    return doc.scope !== "organization" && doc.centerId?.toString() === ctx.centerId;
  }
  if (ctx.activeRole === "teacher") {
    return (
      doc.scope === "class" &&
      doc.centerId?.toString() === ctx.centerId &&
      doc.teacherOwnerId?.toString() === ctx.userId
    );
  }
  return false;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const doc = await Announcement.findById(toObjectId(id));
    if (!doc) throw notFound();
    if (!canManageAnnouncement(ctx, doc)) {
      throw forbidden("You cannot edit this notice.");
    }

    const input = await parseJsonBody(request, updateNoticeSchema);
    doc.title = input.title;
    doc.body = input.body;
    await doc.save();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: doc.organizationId ?? null,
      centerId: doc.centerId ?? null,
      action: "announcement.update",
      resourceType: "announcement",
      resourceId: doc._id.toString(),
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
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const doc = await Announcement.findById(toObjectId(id));
    if (!doc) throw notFound();
    if (!canManageAnnouncement(ctx, doc)) {
      throw forbidden("You cannot delete this notice.");
    }

    doc.state = "archived";
    await doc.save();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: doc.organizationId ?? null,
      centerId: doc.centerId ?? null,
      action: "announcement.archive",
      resourceType: "announcement",
      resourceId: doc._id.toString(),
      outcome: "success",
      requestId,
    });

    return jsonOk({ deleted: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
