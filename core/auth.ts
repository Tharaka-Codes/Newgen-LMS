import type { Types } from "mongoose";
import { connectDB, isValidObjectId, toObjectId } from "./db";
import { forbidden, unauthorized } from "./errors";
import { getRawSessionTokenFromCookies, loadActiveSession } from "./session";
import {
  CenterAssignment,
  Membership,
  StaffGrant,
  StudentProfile,
  type CenterRole,
  type OrganizationRole,
  type PlatformRole,
} from "@/modules/users/models";
import { Center, Organization } from "@/modules/organizations/models";

export interface AuthorizedCenterOption {
  organizationId: string;
  organizationName: string;
  centerId: string;
  centerName: string;
  centerSlug: string;
  timezone: string;
  isMain: boolean;
  role: CenterRole;
  membershipId: string;
  organizationRole: OrganizationRole;
}

export type ActiveRole = "super_admin" | "owner" | "branch_admin" | "teacher" | "staff" | "student";

export interface AuthContext {
  sessionId: string;
  userId: string;
  userObjectId: Types.ObjectId;
  login: string;
  displayName: string;
  email?: string;
  phone?: string;
  platformRole: PlatformRole;
  mustChangePassword: boolean;
  preferences: {
    largeText: boolean;
    compactMode: boolean;
    seasonalAnimation: boolean;
  };
  activeRole: ActiveRole;
  organizationId: string | null;
  organizationObjectId: Types.ObjectId | null;
  organizationName: string | null;
  centerId: string | null;
  centerObjectId: Types.ObjectId | null;
  centerName: string | null;
  centerTimezone: string;
  membershipId: string | null;
  studentProfileId: string | null;
  availableCenters: AuthorizedCenterOption[];
}

export async function getAvailableCenters(userId: Types.ObjectId): Promise<AuthorizedCenterOption[]> {
  const memberships = await Membership.find({ userId, status: "active" }).lean();
  if (memberships.length === 0) return [];

  const orgIds = memberships.map((m) => m.organizationId);
  const orgs = await Organization.find({ _id: { $in: orgIds }, status: "active" }).lean();
  const orgMap = new Map(orgs.map((o) => [o._id.toString(), o]));

  const membershipIds = memberships.map((m) => m._id);
  const assignments = await CenterAssignment.find({
    membershipId: { $in: membershipIds },
    status: "active",
  }).lean();

  const centers = await Center.find({
    organizationId: { $in: orgIds },
    status: "active",
  })
    .sort({ isMain: -1, name: 1 })
    .lean();

  const centerMap = new Map(centers.map((c) => [c._id.toString(), c]));
  const membershipMap = new Map(memberships.map((m) => [m._id.toString(), m]));

  const options: AuthorizedCenterOption[] = [];
  const seen = new Set<string>();

  // Explicit center assignments
  for (const a of assignments) {
    const org = orgMap.get(a.organizationId.toString());
    const center = centerMap.get(a.centerId.toString());
    const membership = membershipMap.get(a.membershipId.toString());
    if (!org || !center || !membership || !a.userId.equals(userId) ||
        !center.organizationId.equals(org._id) || !membership.organizationId.equals(org._id)) continue;
    const key = `${center._id.toString()}:${a.role}`;
    if (seen.has(key)) continue;
    seen.add(key);
    options.push({
      organizationId: org._id.toString(),
      organizationName: org.name,
      centerId: center._id.toString(),
      centerName: center.name,
      centerSlug: center.slug,
      timezone: center.timezone || "Asia/Colombo",
      isMain: center.isMain,
      role: a.role,
      membershipId: membership._id.toString(),
      organizationRole: membership.organizationRole,
    });
  }

  // Owners automatically have access to all active centers in their own organization
  for (const m of memberships) {
    if (m.organizationRole !== "owner") continue;
    const org = orgMap.get(m.organizationId.toString());
    if (!org) continue;
    for (const c of centers) {
      if (c.organizationId.toString() !== org._id.toString()) continue;
      const key = `${c._id.toString()}:owner`;
      if (seen.has(key)) continue;
      seen.add(key);
      options.push({
        organizationId: org._id.toString(),
        organizationName: org.name,
        centerId: c._id.toString(),
        centerName: c.name,
        centerSlug: c.slug,
        timezone: c.timezone || "Asia/Colombo",
        isMain: c.isMain,
        role: "owner",
        membershipId: m._id.toString(),
        organizationRole: "owner",
      });
    }
  }

  return options.sort((a, b) => {
    if (a.organizationName !== b.organizationName) {
      return a.organizationName.localeCompare(b.organizationName);
    }
    if (a.isMain !== b.isMain) return a.isMain ? -1 : 1;
    return a.centerName.localeCompare(b.centerName);
  });
}

export async function getOptionalAuthContext(renew = true): Promise<AuthContext | null> {
  const rawToken = await getRawSessionTokenFromCookies();
  const loaded = await loadActiveSession(rawToken, renew);
  if (!loaded) return null;

  const { session, user } = loaded;
  await connectDB();

  if (user.platformRole === "super_admin") {
    return {
      sessionId: session._id.toString(),
      userId: user._id.toString(),
      userObjectId: user._id,
      login: user.login,
      displayName: user.displayName,
      email: user.email,
      phone: user.phone,
      platformRole: "super_admin",
      mustChangePassword: user.mustChangePassword,
      preferences: user.preferences ?? {
        largeText: false,
        compactMode: false,
        seasonalAnimation: false,
      },
      activeRole: "super_admin",
      organizationId: null,
      organizationObjectId: null,
      organizationName: "Platform Administration",
      centerId: null,
      centerObjectId: null,
      centerName: "All Organizations",
      centerTimezone: "Asia/Colombo",
      membershipId: null,
      studentProfileId: null,
      availableCenters: [],
    };
  }

  const availableCenters = await getAvailableCenters(user._id);
  if (!availableCenters.length) return null;
  const selected =
    availableCenters.find(
      (c) =>
        session.activeCenterId &&
        c.centerId === session.activeCenterId.toString() &&
        (!session.activeOrganizationId ||
          c.organizationId === session.activeOrganizationId.toString())
    ) ?? availableCenters[0] ?? null;

  let studentProfileId: string | null = null;
  if (selected && selected.role === "student") {
    const profile = await StudentProfile.findOne({
      organizationId: toObjectId(selected.organizationId),
      userId: user._id,
      status: "active",
    })
      .select("_id")
      .lean();
    studentProfileId = profile?._id.toString() ?? null;
  }

  return {
    sessionId: session._id.toString(),
    userId: user._id.toString(),
    userObjectId: user._id,
    login: user.login,
    displayName: user.displayName,
    email: user.email,
    phone: user.phone,
    platformRole: user.platformRole,
    mustChangePassword: user.mustChangePassword,
    preferences: user.preferences ?? {
      largeText: false,
      compactMode: false,
      seasonalAnimation: false,
    },
    activeRole: selected ? selected.role : "student",
    organizationId: selected?.organizationId ?? null,
    organizationObjectId: selected ? toObjectId(selected.organizationId) : null,
    organizationName: selected?.organizationName ?? null,
    centerId: selected?.centerId ?? null,
    centerObjectId: selected ? toObjectId(selected.centerId) : null,
    centerName: selected?.centerName ?? null,
    centerTimezone: selected?.timezone ?? "Asia/Colombo",
    membershipId: selected?.membershipId ?? null,
    studentProfileId,
    availableCenters,
  };
}

export async function requireAuth(renew = true): Promise<AuthContext> {
  const ctx = await getOptionalAuthContext(renew);
  if (!ctx) throw unauthorized();
  return ctx;
}

export async function requireSuperAdmin(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (ctx.platformRole !== "super_admin") {
    throw forbidden("Platform administrator access is required.");
  }
  return ctx;
}

export async function requireCenterScope(renew = true): Promise<
  AuthContext & {
    organizationId: string;
    organizationObjectId: Types.ObjectId;
    centerId: string;
    centerObjectId: Types.ObjectId;
  }
> {
  const ctx = await requireAuth(renew);
  if (!ctx.organizationId || !ctx.organizationObjectId || !ctx.centerId || !ctx.centerObjectId) {
    throw forbidden("No active center is assigned to your account.");
  }
  return ctx as AuthContext & {
    organizationId: string;
    organizationObjectId: Types.ObjectId;
    centerId: string;
    centerObjectId: Types.ObjectId;
  };
}

export async function requireRoles(allowed: ActiveRole[]): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!allowed.includes(ctx.activeRole)) {
    throw forbidden("You do not have permission for this section.");
  }
  return ctx;
}

/**
 * Mandatory teacher privacy filter.
 * Every teacher query MUST apply this predicate before pagination, counts, sorting, or projection.
 */
export function buildTeacherScopeFilter(ctx: AuthContext): {
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  teacherOwnerId: Types.ObjectId;
} {
  if (!ctx.organizationObjectId || !ctx.centerObjectId) {
    throw forbidden("No active center selected.");
  }
  return {
    organizationId: ctx.organizationObjectId,
    centerId: ctx.centerObjectId,
    teacherOwnerId: ctx.userObjectId,
  };
}

/** Verify whether a staff user has an explicit active grant for a resource + action. */
export async function hasStaffGrant(options: {
  ctx: AuthContext;
  targetType: "center" | "class" | "assessment";
  targetId: string;
  action: string;
}): Promise<boolean> {
  if (!options.ctx.organizationObjectId || !options.ctx.centerObjectId) return false;
  if (!isValidObjectId(options.targetId)) return false;

  const now = new Date();
  const grant = await StaffGrant.findOne({
    userId: options.ctx.userObjectId,
    organizationId: options.ctx.organizationObjectId,
    centerId: options.ctx.centerObjectId,
    targetType: options.targetType,
    targetId: toObjectId(options.targetId),
    actions: options.action,
    revokedAt: null,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  })
    .select("_id")
    .lean();

  return Boolean(grant);
}

/** Get all explicitly granted target IDs for a staff member in the current center. */
export async function getStaffGrantedTargetIds(
  ctx: AuthContext,
  targetType: "class" | "assessment",
  requiredAction?: string
): Promise<Types.ObjectId[]> {
  if (!ctx.organizationObjectId || !ctx.centerObjectId) return [];
  const now = new Date();
  const filter: Record<string, unknown> = {
    userId: ctx.userObjectId,
    organizationId: ctx.organizationObjectId,
    centerId: ctx.centerObjectId,
    targetType,
    revokedAt: null,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  };
  if (requiredAction) filter.actions = requiredAction;
  const grants = await StaffGrant.find(filter).select("targetId").lean();
  return grants.map((g) => g.targetId);
}
