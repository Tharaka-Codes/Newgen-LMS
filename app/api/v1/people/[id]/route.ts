import { groupSubjects } from "@/modules/learning/access";
import { academicWrite } from "@/core/academic";
import { z } from "zod";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden, notFound } from "@/core/errors";
import { assertTrustedOrigin } from "@/core/csrf";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireCenterScope } from "@/core/auth";
import { objectIdSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { Center } from "@/modules/organizations/models";
import { CenterAssignment, Membership, StaffGrant, User } from "@/modules/users/models";

const updatePersonSchema = z.object({
  displayName: z.string().trim().min(2, "Enter full name").max(120),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  role: z.enum(["branch_admin", "teacher", "staff"]),
  subjectIds: z.array(objectIdSchema).optional(),
  centerIds: z.array(objectIdSchema).min(1, "Select at least one center"),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    if (!["owner","branch_admin"].includes(ctx.activeRole)) {
      throw forbidden("Only administrators can edit people.");
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    await connectDB();
    const input = await parseJsonBody(request, updatePersonSchema);
    return await academicWrite(async () => {
      const targetUserId = toObjectId(id);
      const membership = await Membership.findOne({
        organizationId: ctx.organizationObjectId,
        userId: targetUserId,
        status: "active",
      });
      if (!membership || membership.organizationRole === "student") throw notFound();
      if (membership.organizationRole === "owner") {
        throw forbidden("Only an owner can update an owner record.");
      }

      const byCenter = input.role === "teacher" ? await groupSubjects(ctx, input.centerIds, input.subjectIds ?? []) : null;
      if (ctx.activeRole === "branch_admin") {
        if (membership.organizationRole !== "teacher" || !byCenter || input.centerIds.length !== 1 ||
            input.centerIds[0] !== String(ctx.centerObjectId)) throw forbidden();
        const change = await CenterAssignment.updateOne({
          organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId,
          membershipId: membership._id, role: "teacher", status: "active",
        }, { $set: { subjectIds: byCenter.get(String(ctx.centerObjectId)) } });
        if (!change.matchedCount) throw notFound();
        await recordAudit({ actorUserId: ctx.userObjectId, actorRole: ctx.activeRole,
          organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId,
          action: "teacher.subjects", resourceType: "user", resourceId: id, outcome: "success", requestId });
        return jsonOk({ updated: true }, 200, requestId);
      }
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

      const shared = await Membership.exists({ userId: targetUserId, organizationId: { $ne: ctx.organizationObjectId }, status: "active" });
      if (shared) {
        const account = await User.findById(targetUserId).lean();
        if (!account || account.displayName !== input.displayName || (account.phone || "") !== (input.phone || "") || (account.email || "") !== (input.email || "")) {
          throw conflict("This account is shared. Ask the user to update their profile.");
        }
      } else await User.updateOne(
        { _id: targetUserId },
        {
          $set: {
            displayName: input.displayName,
            email: input.email || undefined,
            phone: input.phone || undefined,
          },
        }
      );

      await StaffGrant.updateMany({
        membershipId: membership._id, revokedAt: null,
        ...(input.role === "staff" ? { centerId: { $nin: input.centerIds.map(toObjectId) } } : {}),
      }, { $set: { revokedAt: new Date() } });
      // Replace non-owner center assignments for this membership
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
              subjectIds: byCenter?.get(String(c._id)) ?? [],
              status: "active",
            },
          },
          { upsert: true }
        );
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
    });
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
    if (ctx.activeRole !== "owner") {
      throw forbidden("Only administrators can remove people.");
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();
    if (id === ctx.userId) {
      throw conflict("You cannot remove your own account.");
    }

    await connectDB();
    return await academicWrite(async () => {
      const targetUserId = toObjectId(id);
      const membership = await Membership.findOne({
        organizationId: ctx.organizationObjectId,
        userId: targetUserId,
        status: "active",
      });
      if (!membership || membership.organizationRole === "student") throw notFound();
      if (membership.organizationRole === "owner") {
        throw conflict("Organization owners cannot be removed here.");
      }

      await StaffGrant.updateMany({ membershipId: membership._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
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
    });
  } catch (err) {
    return jsonError(err, requestId);
  }
}
