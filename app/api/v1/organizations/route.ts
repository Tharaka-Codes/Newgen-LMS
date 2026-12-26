import crypto from "crypto";
import { connectDB, withOptionalTransaction } from "@/core/db";
import { conflict, createRequestId } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireSuperAdmin } from "@/core/auth";
import { createOrganizationSchema } from "@/core/schemas";
import { digestToken, generateOpaqueToken, generateSetupCode, hashPassword, normalizeLogin } from "@/core/password";
import { recordAudit } from "@/core/audit";
import { slugify } from "@/lib/format";
import { Center, Organization } from "@/modules/organizations/models";
import { CenterAssignment, Membership, SetupToken, User } from "@/modules/users/models";

export async function GET() {
  const requestId = createRequestId();
  try {
    await requireSuperAdmin();
    await connectDB();

    const orgs = await Organization.find().sort({ createdAt: -1, _id: -1 }).lean();
    const orgIds = orgs.map((o) => o._id);
    const centers = await Center.find({ organizationId: { $in: orgIds } }).lean();
    const ownerMemberships = await Membership.find({
      organizationId: { $in: orgIds },
      organizationRole: "owner",
    }).lean();
    const ownerIds = ownerMemberships.map((m) => m.userId);
    const owners = await User.find({ _id: { $in: ownerIds } })
      .select("displayName login status")
      .lean();

    const ownerMap = new Map(owners.map((u) => [u._id.toString(), u]));
    const centerCounts = new Map<string, number>();
    for (const c of centers) {
      const k = c.organizationId.toString();
      centerCounts.set(k, (centerCounts.get(k) ?? 0) + 1);
    }

    return jsonOk(
      {
        organizations: orgs.map((o) => {
          const ownerMem = ownerMemberships.find(
            (m) => m.organizationId.toString() === o._id.toString()
          );
          const owner = ownerMem ? ownerMap.get(ownerMem.userId.toString()) : null;
          return {
            id: o._id.toString(),
            name: o.name,
            slug: o.slug,
            status: o.status,
            centerCount: centerCounts.get(o._id.toString()) ?? 0,
            ownerName: owner?.displayName ?? "—",
            ownerLogin: owner?.login ?? "—",
            ownerStatus: owner?.status ?? "—",
            createdAt: o.createdAt,
          };
        }),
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
    const ctx = await requireSuperAdmin();
    const input = await parseJsonBody(request, createOrganizationSchema);
    const ownerLogin = normalizeLogin(input.ownerLogin);

    await connectDB();
    const existingOwner = await User.findOne({ login: ownerLogin }).lean();
    if (existingOwner) {
      throw conflict("An account with that owner login already exists.");
    }

    const setupCode = generateSetupCode();
    const randomPlaceholderPass = generateOpaqueToken(24);
    const passwordHash = await hashPassword(randomPlaceholderPass);
    const expiresAt = new Date(Date.now() + 72 * 3_600_000);

    const created = await withOptionalTransaction(async (session) => {
      const opts = session ? { session } : {};
      const orgSlug = slugify(input.organizationName, true);
      const centerSlug = slugify(input.mainCenterName, true);

      const [org] = await Organization.create(
        [
          {
            name: input.organizationName,
            slug: orgSlug,
            status: "active",
            createdBy: ctx.userObjectId,
          },
        ],
        opts
      );

      const [mainCenter] = await Center.create(
        [
          {
            organizationId: org._id,
            name: input.mainCenterName,
            slug: centerSlug,
            isMain: true,
            timezone: input.timezone,
            status: "active",
          },
        ],
        opts
      );

      await Organization.updateOne(
        { _id: org._id },
        { $set: { mainCenterId: mainCenter._id } },
        opts
      );

      const [ownerUser] = await User.create(
        [
          {
            login: ownerLogin,
            displayName: input.ownerName,
            email: input.ownerEmail || undefined,
            phone: input.ownerPhone || undefined,
            passwordHash,
            platformRole: "none",
            status: "invited",
            mustChangePassword: true,
          },
        ],
        opts
      );

      const [membership] = await Membership.create(
        [
          {
            organizationId: org._id,
            userId: ownerUser._id,
            organizationRole: "owner",
            status: "active",
          },
        ],
        opts
      );

      await CenterAssignment.create(
        [
          {
            organizationId: org._id,
            centerId: mainCenter._id,
            membershipId: membership._id,
            userId: ownerUser._id,
            role: "owner",
            status: "active",
          },
        ],
        opts
      );

      await SetupToken.create(
        [
          {
            purpose: "activate",
            userId: ownerUser._id,
            digest: digestToken(setupCode.toUpperCase()),
            expiresAt,
            createdBy: ctx.userObjectId,
          },
        ],
        opts
      );

      return {
        organizationId: org._id.toString(),
        mainCenterId: mainCenter._id.toString(),
        ownerUserId: ownerUser._id.toString(),
        setupCodeRef: crypto.createHash("sha256").update(setupCode).digest("hex").slice(0, 8),
      };
    });

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      action: "organization.create",
      resourceType: "organization",
      resourceId: created.organizationId,
      outcome: "success",
      requestId,
      metadata: { setupCodeRef: created.setupCodeRef },
    });

    return jsonOk(
      {
        organizationId: created.organizationId,
        mainCenterId: created.mainCenterId,
        ownerLogin,
        setupCode, // Shown once for copy-once handoff
        expiresAt,
      },
      201,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
