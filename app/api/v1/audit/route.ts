import { connectDB } from "@/core/db";
import { createRequestId, forbidden } from "@/core/errors";
import { jsonError, jsonOk } from "@/core/http";
import { requireAuth } from "@/core/auth";
import { AuditEvent } from "@/core/audit";

export async function GET() {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    if (!["super_admin", "owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden();
    }

    await connectDB();
    const filter: Record<string, unknown> = {};
    if (ctx.activeRole === "owner") {
      filter.organizationId = ctx.organizationObjectId;
    } else if (ctx.activeRole === "branch_admin") {
      filter.organizationId = ctx.organizationObjectId;
      filter.centerId = ctx.centerObjectId;
    }

    const events = await AuditEvent.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return jsonOk(
      {
        events: events.map((e) => ({
          id: e._id.toString(),
          actorRole: e.actorRole ?? "—",
          action: e.action,
          resourceType: e.resourceType,
          resourceId: e.resourceId ?? "",
          outcome: e.outcome,
          requestId: e.requestId ?? "",
          createdAt: e.createdAt,
        })),
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
