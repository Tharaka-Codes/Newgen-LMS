import { requireCenterScope, buildTeacherScopeFilter } from "@/core/auth";
import { academicWrite } from "@/core/academic";
import { toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { delegationSchema, objectIdSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { CenterAssignment, StaffGrant, User } from "@/modules/users/models";
import { ClassModel } from "@/modules/learning/models";
import { Assessment } from "@/modules/assessments/models";

async function targetScope(type: string, id: string) {
  const ctx = await requireCenterScope();
  if (ctx.activeRole !== "teacher") throw forbidden();
  if (type !== "assessment" && type !== "class") throw notFound();
  const targetId = toObjectId(objectIdSchema.parse(id));
  const filter = { ...buildTeacherScopeFilter(ctx), _id: targetId };
  const exists = type === "class"
    ? await ClassModel.exists({ ...filter, status: "active" })
    : type === "assessment" && await Assessment.exists({ ...filter, state: { $ne: "archived" } });
  if (!exists) throw notFound();
  const center = { organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId };
  const staff = { ...center, role: "staff", status: "active" } as const;
  const target = { ...center, targetId, targetType: type } as const;
  return { ctx, staff, target };
}

export async function GET(request: Request) {
  const rid = createRequestId();
  try {
    const params = new URL(request.url).searchParams;
    const { staff, target } = await targetScope(params.get("type") ?? "", params.get("id") ?? "");
    const ids = await CenterAssignment.distinct("userId", staff);
    const users = await User.find({ _id: { $in: ids }, status: "active" }).select("displayName login").sort({ createdAt: -1, _id: -1 }).lean();
    const grants = await StaffGrant.find({ ...target, revokedAt: null,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }).lean();
    return jsonOk(users.map(user => ({
      id: String(user._id), name: user.displayName, login: user.login,
      actions: grants.filter(g => g.userId.equals(user._id)).flatMap(g => g.actions),
    })), 200, rid);
  } catch (err) { return jsonError(err, rid); }
}

export async function PUT(request: Request) {
  const rid = createRequestId();
  try {
    const input = await parseJsonBody(request, delegationSchema);
    const userId = toObjectId(input.userId);
    await academicWrite(async () => {
      const { ctx, staff, target } = await targetScope(input.targetType, input.targetId);
      const assignment = await CenterAssignment.findOneAndUpdate({ ...staff, userId }, { $currentDate: { updatedAt: true } }).lean();
      if (!assignment || !await User.exists({ _id: userId, status: "active" })) throw notFound();
      const actions = [];
      if (input.attendance) actions.push("attendance");
      if (input.marks) actions.push("enter_marks");
      const filter = { ...target, userId, revokedAt: null };
      await StaffGrant.updateMany(filter, { $set: { revokedAt: new Date() } });
      if (actions.length) {
        await StaffGrant.create({ ...filter, membershipId: assignment.membershipId,
          grantedBy: ctx.userObjectId, actions: ["view", ...actions] });
      }
      await recordAudit({ actorUserId: ctx.userObjectId, actorRole: ctx.activeRole,
        organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId,
        action: actions.length ? "staff.assign" : "staff.revoke", resourceType: input.targetType,
        resourceId: input.targetId, outcome: "success", requestId: rid, metadata: { userId: input.userId, actions } });
    });
    return jsonOk({ saved: true }, 200, rid);
  } catch (err) { return jsonError(err, rid); }
}
