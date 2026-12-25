import { connectDB, toObjectId } from "@/core/db";
import { createRequestId, forbidden } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireAuth } from "@/core/auth";
import { switchContextSchema } from "@/core/schemas";
import { Session } from "@/modules/users/models";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    const input = await parseJsonBody(request, switchContextSchema);

    const target = ctx.availableCenters.find(
      (c) => c.organizationId === input.organizationId && c.centerId === input.centerId
    );
    if (!target) {
      throw forbidden("You are not authorized to access that center.");
    }

    await connectDB();
    await Session.updateOne(
      { _id: toObjectId(ctx.sessionId), userId: ctx.userObjectId },
      {
        $set: {
          activeOrganizationId: toObjectId(target.organizationId),
          activeCenterId: toObjectId(target.centerId),
        },
      }
    );

    return jsonOk({ activeCenter: target }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
