import { teacherRoster } from "@/modules/learning/access";
import { connectDB, toObjectId } from "@/core/db";
import { conflict, createRequestId, forbidden } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { buildTeacherScopeFilter, requireCenterScope } from "@/core/auth";
import { studentInputSchema } from "@/core/schemas";
import { digestToken, generateOpaqueToken, generateSetupCode, hashPassword, normalizeLogin } from "@/core/password";
import { recordAudit } from "@/core/audit";
import { normalizeAdmissionNumber } from "@/lib/format";
import { Mark } from "@/modules/assessments/models";
import { computePercentage } from "@/modules/reporting/calculations";
import { academicWrite } from "@/core/academic";
import { ClassModel, Enrollment } from "@/modules/learning/models";
import { CenterAssignment, Membership, SetupToken, StudentProfile, User } from "@/modules/users/models";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    if (!["teacher", "owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden();
    }

    await connectDB();
    const url = new URL(request.url);
    const search = (url.searchParams.get("q") || "").trim().toLowerCase();

    const profileFilter: Record<string, unknown> = {
      organizationId: ctx.organizationObjectId,
      status: "active",
    };

    if (ctx.activeRole === "teacher") {
      profileFilter._id = { $in: await teacherRoster(ctx) };
    }

    profileFilter.userId = { $in: await CenterAssignment.distinct("userId", {
        organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId, role: "student", status: "active",
      }) };
    const profiles = await StudentProfile.find(profileFilter).sort({ createdAt: -1, _id: -1 }).lean();
    const userIds = profiles.map((p) => p.userId);
    const users = await User.find({ _id: { $in: userIds } })
      .select("displayName login status")
      .lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));

    let rows = profiles.map((p) => {
      const u = userMap.get(p.userId.toString());
      return {
        id: p._id.toString(),
        userId: p.userId.toString(),
        displayName: u?.displayName ?? "Student",
        login: u?.login ?? "",
        admissionNumber: p.admissionNumber,
        grade: p.grade,
        status: u?.status ?? "active",
      };
    });

    if (search) {
      rows = rows.filter(
        (r) =>
          r.displayName.toLowerCase().includes(search) ||
          r.admissionNumber.toLowerCase().includes(search) ||
          r.login.toLowerCase().includes(search)
      );
    }

    const totals = await Mark.aggregate<{ _id: string; earned: number; possible: number }>([
      { $match: {
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        ...(ctx.activeRole === "teacher" ? buildTeacherScopeFilter(ctx) : {}),
        studentId: { $in: rows.map(row => toObjectId(row.id)) },
        publishedAt: { $ne: null }, resultState: "scored",
        score: { $type: "number" }, maxMarksSnapshot: { $gt: 0 },
      } },
      { $group: { _id: "$studentId", earned: { $sum: "$score" }, possible: { $sum: "$maxMarksSnapshot" } } },
    ]);
    const scores = new Map(totals.map(t => [String(t._id), computePercentage(t.earned, t.possible)]));
    return jsonOk({ students: rows.map(row => ({ ...row, overall: scores.get(row.id) ?? null })) }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    if (!["teacher", "owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden();
    }

    await connectDB();
    const input = await parseJsonBody(request, studentInputSchema);
    const normalizedAdmissionNumber = normalizeAdmissionNumber(input.admissionNumber);

    return await academicWrite(async () => {
      const cls = ctx.activeRole === "teacher" && input.classId ? await ClassModel.findOne({
        ...buildTeacherScopeFilter(ctx), status: "active", _id: toObjectId(input.classId), grade: input.grade,
      }).lean() : null;
      if (ctx.activeRole === "teacher" && !cls) throw forbidden("Choose your own class for this grade.");
      const existingProfile = await StudentProfile.findOne({
        organizationId: ctx.organizationObjectId,
        normalizedAdmissionNumber,
        status: "active",
      }).lean();
      if (existingProfile) {
        throw conflict("A student with this admission number already exists.");
      }

      const rawLogin = input.login?.trim() || `stu.${normalizedAdmissionNumber.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
      const login = normalizeLogin(rawLogin);

      const existingUser = await User.findOne({ login }).lean();
      if (existingUser) {
        throw conflict("An account with this login ID already exists.");
      }

      const setupCode = generateSetupCode();
      const passwordHash = await hashPassword(generateOpaqueToken(24));

      const user = await User.create({
        login,
        displayName: input.displayName,
        passwordHash,
        platformRole: "none",
        status: "invited",
        mustChangePassword: true,
      });

      const membership = await Membership.create({
        organizationId: ctx.organizationObjectId,
        userId: user._id,
        organizationRole: "student",
        status: "active",
      });

      await CenterAssignment.create({
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        membershipId: membership._id,
        userId: user._id,
        role: "student",
        status: "active",
      });

      const profile = await StudentProfile.create({
        organizationId: ctx.organizationObjectId,
        membershipId: membership._id,
        userId: user._id,
        admissionNumber: input.admissionNumber.trim(),
        normalizedAdmissionNumber,
        grade: input.grade,
        guardianName: input.guardianName || "",
        guardianPhone: input.guardianPhone || "",
        status: "active",
        createdBy: ctx.userObjectId,
      });

      if (cls) await Enrollment.create({
        ...buildTeacherScopeFilter(ctx), classId: cls._id, studentId: profile._id,
        status: "active", joinedAt: new Date(), createdBy: ctx.userObjectId,
      });
      await SetupToken.create({
        purpose: "activate",
        userId: user._id,
        digest: digestToken(setupCode.toUpperCase()),
        expiresAt: new Date(Date.now() + 14 * 86_400_000),
        createdBy: ctx.userObjectId,
      });

      await recordAudit({
        actorUserId: ctx.userObjectId,
        actorRole: ctx.activeRole,
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        action: "student.create",
        resourceType: "studentProfile",
        resourceId: profile._id.toString(),
        outcome: "success",
        requestId,
      });

      return jsonOk(
        {
          id: profile._id.toString(),
          displayName: user.displayName,
          login: user.login,
          admissionNumber: profile.admissionNumber,
          grade: profile.grade,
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
