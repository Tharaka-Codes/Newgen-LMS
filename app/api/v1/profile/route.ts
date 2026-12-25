import { connectDB } from "@/core/db";
import { createRequestId } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireAuth } from "@/core/auth";
import { preferencesInputSchema, profileUpdateInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { User } from "@/modules/users/models";

export async function PATCH(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    await connectDB();
    const input = await parseJsonBody(request, profileUpdateInputSchema);

    await User.updateOne(
      { _id: ctx.userObjectId },
      {
        $set: {
          displayName: input.displayName,
          email: input.email || undefined,
          phone: input.phone || undefined,
        },
      }
    );

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      action: "profile.update",
      resourceType: "user",
      resourceId: ctx.userId,
      outcome: "success",
      requestId,
    });

    return jsonOk({ updated: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    await connectDB();
    const input = await parseJsonBody(request, preferencesInputSchema);
    const update: Record<string, boolean> = {};
    if (typeof input.largeText === "boolean") update["preferences.largeText"] = input.largeText;
    if (typeof input.compactMode === "boolean") update["preferences.compactMode"] = input.compactMode;
    if (typeof input.seasonalAnimation === "boolean") {
      update["preferences.seasonalAnimation"] = input.seasonalAnimation;
    }
    if (Object.keys(update).length > 0) {
      await User.updateOne({ _id: ctx.userObjectId }, { $set: update });
    }
    return jsonOk({ updated: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
