import { connectDB } from "@/core/db";
import { createRequestId, validationError } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireAuth } from "@/core/auth";
import { hashPassword, verifyPassword } from "@/core/password";
import { revokeOtherSessions } from "@/core/session";
import { changePasswordInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { User } from "@/modules/users/models";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    await connectDB();
    const input = await parseJsonBody(request, changePasswordInputSchema);

    const user = await User.findById(ctx.userObjectId).select("+passwordHash");
    if (!user) throw validationError({ currentPassword: "Account not found." });

    const matches = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!matches) {
      throw validationError({ currentPassword: "Current password is incorrect." });
    }

    const nextHash = await hashPassword(input.newPassword);
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          passwordHash: nextHash,
          mustChangePassword: false,
          passwordChangedAt: new Date(),
        },
        $inc: { authVersion: 1 },
      }
    );

    const revokedCount = await revokeOtherSessions(ctx.sessionId, ctx.userId);
    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "auth.change_password",
      resourceType: "user",
      resourceId: ctx.userId,
      outcome: "success",
      requestId,
      metadata: { revokedOtherSessions: revokedCount },
    });

    return jsonOk({ changed: true, revokedOtherSessions: revokedCount }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
