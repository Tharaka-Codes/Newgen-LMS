import { connectDB } from "@/core/db";
import { createRequestId, forbidden } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireAuth } from "@/core/auth";
import { createCenterSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { slugify } from "@/lib/format";
import { Center } from "@/modules/organizations/models";

export async function GET() {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    await connectDB();

    if (ctx.platformRole === "super_admin") {
      const all = await Center.find().sort({ createdAt: -1, _id: -1 }).lean();
      return jsonOk(
        {
          centers: all.map((c) => ({
            id: c._id.toString(),
            organizationId: c.organizationId.toString(),
            name: c.name,
            slug: c.slug,
            isMain: c.isMain,
            timezone: c.timezone,
            address: c.address ?? "",
            phone: c.phone ?? "",
            status: c.status,
          })),
        },
        200,
        requestId
      );
    }

    if (!ctx.organizationObjectId) {
      return jsonOk({ centers: [] }, 200, requestId);
    }

    const query =
      ctx.activeRole === "owner"
        ? { organizationId: ctx.organizationObjectId, status: "active" as const }
        : {
            _id: { $in: ctx.availableCenters.map((c) => c.centerId) },
            organizationId: ctx.organizationObjectId,
            status: "active" as const,
          };

    const centers = await Center.find(query).sort({ createdAt: -1, _id: -1 }).lean();
    return jsonOk(
      {
        centers: centers.map((c) => ({
          id: c._id.toString(),
          organizationId: c.organizationId.toString(),
          name: c.name,
          slug: c.slug,
          isMain: c.isMain,
          timezone: c.timezone,
          address: c.address ?? "",
          phone: c.phone ?? "",
          status: c.status,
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
    const ctx = await requireAuth();
    if (ctx.activeRole !== "owner" || !ctx.organizationObjectId) {
      throw forbidden("Only the organization owner can create sub-centers.");
    }

    await connectDB();
    const input = await parseJsonBody(request, createCenterSchema);
    const center = await Center.create({
      organizationId: ctx.organizationObjectId,
      name: input.name,
      slug: slugify(input.name, true),
      isMain: false,
      timezone: input.timezone,
      address: input.address || "",
      phone: input.phone || "",
      status: "active",
    });

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId: ctx.organizationObjectId,
      centerId: center._id,
      action: "center.create",
      resourceType: "center",
      resourceId: center._id.toString(),
      outcome: "success",
      requestId,
    });

    return jsonOk(
      {
        id: center._id.toString(),
        name: center.name,
        slug: center.slug,
        isMain: center.isMain,
        timezone: center.timezone,
      },
      201,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
