import { groupSubjects } from "@/modules/learning/access";
import { academicWrite } from "@/core/academic";
import { connectDB, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireCenterScope } from "@/core/auth";
import { personCreateSchema } from "@/core/schemas";
import { digestToken, generateOpaqueToken, generateSetupCode, hashPassword, normalizeLogin } from "@/core/password";
import { recordAudit } from "@/core/audit";
import { ClassModel, Subject } from "@/modules/learning/models";
import { Center } from "@/modules/organizations/models";
import { CenterAssignment, Membership, SetupToken, User } from "@/modules/users/models";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    if (!["owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden("Only administrators can view people in this center.");
    }

    const url = new URL(request.url);
    const roleFilter = url.searchParams.get("role");

    await connectDB();
    const assignmentFilter: Record<string, unknown> = {
      organizationId: ctx.organizationObjectId,
      status: "active",
    };
    if (ctx.activeRole !== "owner") {
      assignmentFilter.centerId = ctx.centerObjectId;
    }
    if (roleFilter && ["branch_admin", "teacher", "staff", "owner"].includes(roleFilter)) {
      assignmentFilter.role = roleFilter;
    } else {
      assignmentFilter.role = { $in: ["owner", "branch_admin", "teacher", "staff"] };
    }

    const assignments = await CenterAssignment.find(assignmentFilter).lean();
    const userIds = Array.from(new Set(assignments.map((a) => a.userId.toString()))).map(toObjectId);
    const users = await User.find({ _id: { $in: userIds } })
      .sort({ createdAt: -1, _id: -1 }).select("displayName login email phone status")
      .lean();
    const centerIds = Array.from(new Set(assignments.map((a) => a.centerId.toString()))).map(toObjectId);
    const centers = await Center.find({ _id: { $in: centerIds } })
      .select("name isMain")
      .lean();

    const centerMap = new Map(centers.map((c) => [c._id.toString(), c.name]));

    const scope = { organizationId: ctx.organizationObjectId, status: "active" as const,
      ...(ctx.activeRole === "owner" ? {} : { centerId: ctx.centerObjectId }) };
    const subjects = await Subject.find(scope).sort({ name: 1 }).select("name centerId").lean();
    const legacy = await ClassModel.find({ ...scope, teacherOwnerId: { $in: assignments
      .filter(a => a.role === "teacher" && !a.subjectIds).map(a => a.userId) } })
      .select("teacherOwnerId subjectId centerId").lean();
    const grouped = users.map((u) => {
      const userAssignments = assignments.filter((a) => a.userId.toString() === u._id.toString());
      return {
        id: u._id.toString(),
        displayName: u.displayName,
        login: u.login,
        email: u.email ?? "",
        phone: u.phone ?? "",
        status: u.status,
        roles: Array.from(new Set(userAssignments.map((a) => a.role))),
        centers: userAssignments.map((a) => ({
          centerId: a.centerId.toString(),
          subjectIds: a.role === "teacher" ? (a.subjectIds ?? legacy.filter(c =>
            c.teacherOwnerId.equals(a.userId) && c.centerId.equals(a.centerId)).map(c => c.subjectId)).map(String) : [],
          centerName: centerMap.get(a.centerId.toString()) ?? "Center",
          role: a.role,
        })),
      };
    });

    return jsonOk({ people: grouped, subjects: subjects.map(s => ({ id: String(s._id), name: s.name, centerId: String(s.centerId) })) }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    if (!["owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden("Only administrators can add people.");
    }

    const input = await parseJsonBody(request, personCreateSchema);
    if (ctx.activeRole === "branch_admin" && (input.role !== "teacher" ||
        input.centerIds.length !== 1 || input.centerIds[0] !== String(ctx.centerObjectId))) throw forbidden();
    const login = normalizeLogin(input.login);
    await connectDB();

    return await academicWrite(async () => {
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

      const byCenter = input.role === "teacher" ? await groupSubjects(ctx, input.centerIds, input.subjectIds ?? []) : null;
      let user = await User.findOne({ login });
      let setupCode: string | null = null;
      if (user && ctx.activeRole === "branch_admin") throw conflict("Login already in use. Contact the owner.");
      if (user && (user.platformRole === "super_admin" || !await Membership.exists({
        organizationId: ctx.organizationObjectId, userId: user._id, status: "left",
      }))) throw conflict("Login is in use. Choose another login or edit the existing person.");

      if (!user) {
        setupCode = generateSetupCode();
        const passwordHash = await hashPassword(generateOpaqueToken(24));
        user = await User.create({
          login,
          displayName: input.displayName,
          email: input.email || undefined,
          phone: input.phone || undefined,
          passwordHash,
          platformRole: "none",
          status: "invited",
          mustChangePassword: true,
        });

        await SetupToken.create({
          purpose: "activate",
          userId: user._id,
          digest: digestToken(setupCode.toUpperCase()),
          expiresAt: new Date(Date.now() + 72 * 3_600_000),
          createdBy: ctx.userObjectId,
        });
      }

      const existingMembership = await Membership.findOne({
        organizationId: ctx.organizationObjectId,
        userId: user._id,
      });

      if (existingMembership && existingMembership.status !== "left") throw conflict("This person already belongs to your organization. Edit their centers instead.");
      if (existingMembership) { existingMembership.status = "active"; existingMembership.organizationRole = input.role; await existingMembership.save(); }
      const membership =
        existingMembership ||
        (await Membership.create({
          organizationId: ctx.organizationObjectId,
          userId: user._id,
          organizationRole: input.role,
          status: "active",
        }));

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
              userId: user._id,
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
        action: "person.assign",
        resourceType: "user",
        resourceId: user._id.toString(),
        outcome: "success",
        requestId,
        metadata: { role: input.role, centerCount: validCenters.length },
      });

      return jsonOk(
        {
          id: user._id.toString(),
          login: user.login,
          displayName: user.displayName,
          role: input.role,
          setupCode,
        },
        201,
        requestId
      );
    });
  } catch (err) {
    return jsonError(err, requestId);
  }
}
