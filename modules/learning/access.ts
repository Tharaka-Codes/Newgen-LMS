import { buildTeacherScopeFilter, type requireCenterScope } from "@/core/auth";
import { toObjectId } from "@/core/db";
import { forbidden, validationError } from "@/core/errors";
import { CenterAssignment, StudentProfile } from "@/modules/users/models";
import { ClassModel, Enrollment, Subject } from "./models";

type Context = Awaited<ReturnType<typeof requireCenterScope>>;

export async function teacherSubjects(ctx: Context) {
  const assignment = await CenterAssignment.findOne({
    organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId,
    userId: ctx.userObjectId, role: "teacher", status: "active",
  }).lean();
  if (!assignment) return [];
  // Legacy assignments inherit only subjects already taught in this center.
  return assignment.subjectIds ?? ClassModel.distinct("subjectId", { ...buildTeacherScopeFilter(ctx), status: "active" });
}

export async function checkTeacherSubject(ctx: Context, id: string) {
  if (!(await teacherSubjects(ctx)).some(subject => String(subject) === id))
    throw forbidden("Ask your center to assign this subject first.");
}

export async function groupSubjects(ctx: Context, centers: string[], ids: string[]) {
  const subjects = await Subject.find({
    organizationId: ctx.organizationObjectId, centerId: { $in: centers.map(toObjectId) },
    _id: { $in: ids.map(toObjectId) }, status: "active",
  }).select("centerId").lean();
  const grouped = new Map(centers.map(id => [id, subjects.filter(s => String(s.centerId) === id).map(s => s._id)]));
  if (!centers.length || subjects.length !== ids.length || [...grouped.values()].some(group => !group.length)) {
    const message = "Choose at least one subject for each center.";
    throw validationError({ subjectIds: message }, message);
  }
  return grouped;
}

export async function gradeStudents(ctx: Context, grade: number) {
  const users = await CenterAssignment.distinct("userId", {
    organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId, role: "student", status: "active",
  });
  return StudentProfile.find({ organizationId: ctx.organizationObjectId, userId: { $in: users }, grade, status: "active" }).select("_id").lean();
}

export async function teacherRoster(ctx: Context) {
  const scope = buildTeacherScopeFilter(ctx);
  const classes = await ClassModel.distinct("_id", { ...scope, status: "active" });
  return Enrollment.distinct("studentId", { ...scope, classId: { $in: classes }, status: "active" });
}
