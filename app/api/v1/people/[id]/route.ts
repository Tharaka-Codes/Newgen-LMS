import { z } from "zod";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound } from "@/core/errors";
import { assertTrustedOrigin } from "@/core/csrf";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireCenterScope } from "@/core/auth";
import { objectIdSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { Center } from "@/modules/organizations/models";
import { CenterAssignment, Membership, User } from "@/modules/users/models";

const updatePersonSchema = z.object({
  displayName: z.string().trim().min(2, "Enter full name").max(120),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  role: z.enum(["branch_admin", "teacher", "staff"]),
  centerIds: z.array(objectIdSchema).min(1, "Select at least one center"),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    if (!["owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden("Only administrators can edit people.");
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const targetUserId = toObjectId(id);
    const membership = await Membership.findOne({
      organizationId: ctx.organizationObjectId,
      userId: targetUserId,
    });
    if (!membership) throw notFound();
    if (membership.organizationRole === "owner" && ctx.activeRole !== "owner") {
      throw forbidden("Only an owner can update an owner record.");
    }

    const input = await parseJsonBody(request, updatePersonSchema);
    const validCenters = await Center.find({
      _id: { $in: input.centerIds.map(toObjectId) },
      organizationId: ctx.organizationObjectId,
      status: "active",
    })
      .select("_id")
      .lean();
    if (validCenters.length !== input.centerIds.length) {
      throw forbidden("One or more selected centers are not in your organization.");
    }

    await User.updateOne(
      { _id: targetUserId },
      {
        $set: {
          displayName: input.displayName,
          email: input.email || undefined,
          phone: input.phone || undefined,
        },
      }
    );

    // Replace non-owner center assignments for this membership
    if (membership.organizationRole !== "owner") {
      membership.organizationRole = input.role;
      await membership.save();

      await CenterAssignment.updateMany(
        {
          organizationId: ctx.organizationObjectId,
          membershipId: membership._id,
          role: { $in: ["branch_admin", "teacher", "staff"] },
        },
        { $set: { status: "revoked" } }
      );

      for (const c of validCenters) {
        await CenterAssignment.updateOne(
          {
            centerId: c._id,
            membershipId: membership._id,
            role: input.role,
          },
          {
            $set: {
              organizationId: ctx.organizationObjectId,
              centerId: c._id,
              membershipId: membership._id,
              userId: targetUserId,
              role: input.role,
              status: "active",
            },
          },
          { upsert: true }
        );
      }
    }

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "person.update",
      resourceType: "user",
      resourceId: id,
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
    if (!["owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden("Only administrators can remove people.");
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();
    if (id === ctx.userId) {
      throw conflict("You cannot remove your own account.");
    }

    await connectDB();
    const targetUserId = toObjectId(id);
    const membership = await Membership.findOne({
      organizationId: ctx.organizationObjectId,
      userId: targetUserId,
    });
    if (!membership) throw notFound();
    if (membership.organizationRole === "owner") {
      throw conflict("Organization owners cannot be removed here.");
    }

    membership.status = "left";
    await membership.save();

    await CenterAssignment.updateMany(
      {
        organizationId: ctx.organizationObjectId,
        membershipId: membership._id,
      },
      { $set: { status: "revoked" } }
    );

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "person.revoke",
      resourceType: "user",
      resourceId: id,
      outcome: "success",
      requestId,
    });

    return jsonOk({ deleted: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
