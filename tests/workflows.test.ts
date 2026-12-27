import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { Types } from "mongoose";
import { connectDB, disconnectDB } from "@/core/db";
import { scheduledInstant } from "@/core/academic";
import { CenterAssignment, User } from "@/modules/users/models";
import { Enrollment, Subject } from "@/modules/learning/models";
import { Announcement, noticeAudience } from "@/modules/notices/models";
import { Mark } from "@/modules/assessments/models";
import { POST as createClass } from "@/app/api/v1/classes/route";
import { POST as createTest, GET as tests } from "@/app/api/v1/assessments/route";
import { POST as save } from "@/app/api/v1/assessments/[id]/marks/route";
import { POST as publish } from "@/app/api/v1/assessments/[id]/publish/route";
import { PATCH as update, DELETE as archive } from "@/app/api/v1/assessments/[id]/route";
import { PUT as delegate } from "@/app/api/v1/delegations/route";
import { POST as attendance } from "@/app/api/v1/attendance/route";

const oid = () => new Types.ObjectId();
const scope = { organizationId: oid(), centerId: oid() };
const teacher = oid(), staff = oid(), student = oid();
let actor = teacher, role = "teacher";
vi.mock("@/core/auth", async (original) => ({
  ...await original<typeof import("@/core/auth")>(),
  requireCenterScope: async () => ({
    activeRole: role, userId: String(actor), userObjectId: actor,
    organizationObjectId: scope.organizationId, centerObjectId: scope.centerId,
    centerTimezone: "Asia/Colombo", studentProfileId: role === "student" ? String(actor) : null,
  }),
}));

function request(body: unknown, method = "POST") {
  return new Request("http://localhost:3000/api", {
    method, headers: { origin: "http://localhost:3000", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

let db: MongoMemoryReplSet;
let classId: string;
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  vi.stubEnv("MONGODB_URI", db.getUri());
  vi.stubEnv("MONGODB_DB", "workflow_test");
  await connectDB();
  await User.create({ _id: staff, displayName: "Assistant", login: "assistant", status: "active", passwordHash: "test" });
  await CenterAssignment.create({ ...scope, userId: staff, role: "staff", membershipId: oid(), status: "active" });
  const subject = await Subject.create({ ...scope, name: "Math", code: "MA", normalizedCode: "MA", grades: [6, 10], createdBy: teacher });
  await CenterAssignment.create({ ...scope, userId: teacher, membershipId: oid(), role: "teacher", subjectIds: [subject._id] });
  const values = { subjectId: String(subject._id), grade: 10, title: "Math class" };
  role = "owner";
  expect((await createClass(request(values))).status).toBe(403);
  role = "teacher";
  expect((await createClass(request({ ...values, grade: 9 }))).status).toBe(422);
  classId = (await (await createClass(request(values))).json()).data.id;
  await Enrollment.create({ ...scope, classId, studentId: student, teacherOwnerId: teacher, createdBy: teacher });
}, 30000);
afterAll(async () => {
  await disconnectDB();
  await db?.stop();
  vi.unstubAllEnvs();
});

it("converts local start time and rejects nonexistent dates", () => {
  expect(scheduledInstant("2026-12-26", "01:30", "Asia/Colombo").toISOString()).toBe("2026-12-25T20:00:00.000Z");
  expect(() => scheduledInstant("2026-03-08", "02:30", "America/New_York")).toThrow();
});

it("prevents a class filter from expanding a student's scope", async () => {
  role = "teacher";
  const values = { classId, title: "Future", localDate: "2099-01-01", localTime: "12:00", maxMarks: 10 };
  const future = await createTest(request(values));
  expect(future.status).toBe(201);
  const { id } = (await future.json()).data;
  const params = Promise.resolve({ id });
  expect((await save(request({ assessmentId: id, entries: [{studentId: String(student), score: 7, resultState: "scored"}], expectedRevision: 1 }), { params })).status).toBe(409);
  expect((await publish(request({ expectedRevision: 1 }), { params })).status).toBe(409);
  role = "student";
  actor = student;
  await Enrollment.deleteMany({ classId });
  try {
    const res = await tests(new Request("http://localhost/api?classId=" + classId));
    expect((await res.json()).data.assessments).toEqual([]);
  } finally {
    actor = teacher;
    await Enrollment.create({ ...scope, classId, studentId: student, teacherOwnerId: teacher, createdBy: teacher });
  }
});

it("scopes grants, separates attendance from marks, and locks publication atomically", async () => {
  role = "teacher";
  const values = { classId, title: "Quiz", type: "quiz", localDate: "2024-01-01", localTime: "08:00", maxMarks: 10 };
  const { id } = (await (await createTest(request(values))).json()).data;
  const params = Promise.resolve({ id });
  const grant = (attendance: boolean, marks: boolean) => delegate(request({
    userId: String(staff), targetType: "assessment", targetId: id, attendance, marks,
  }, "PUT"));
  const draft = (score: number, expectedRevision: number) => save(request({
    assessmentId: id, expectedRevision, entries: [{ studentId: String(student), score, resultState: "scored" }],
  }), { params });
  actor = oid();
  expect((await grant(true, true)).status).toBe(404);
  actor = teacher;
  expect((await grant(true, false)).status).toBe(200);
  actor = staff;
  role = "staff";
  expect((await draft(5, 1)).status).toBe(403);
  const sheet = () => attendance(request({ targetType: "assessment_session", targetId: id, localDate: values.localDate,
    state: "finalized", entries: [{ studentId: String(student), status: "present" }] }));
  expect((await sheet()).status).toBe(200);
  expect((await sheet()).status).toBe(409);
  actor = teacher;
  role = "teacher";
  expect((await grant(false, true)).status).toBe(200);
  actor = staff;
  role = "staff";
  expect((await sheet()).status).toBe(403);
  expect((await draft(0, 1)).status).toBe(200);
  expect((await publish(request({ expectedRevision: 2 }), { params })).status).toBe(403);
  actor = teacher;
  role = "teacher";
  expect((await grant(false, false)).status).toBe(200);
  actor = staff;
  role = "staff";
  expect((await draft(5, 2)).status).toBe(403);
  actor = teacher;
  role = "teacher";
  expect((await draft(9, 1)).status).toBe(409);
  expect((await publish(request({ expectedRevision: 2, createNotice: true }), { params })).status).toBe(200);
  expect((await draft(9, 3)).status).toBe(409);
  expect((await publish(request({ expectedRevision: 3, createNotice: true }), { params })).status).toBe(409);
  const notice = { resultAssessmentId: id };
  expect(await Announcement.countDocuments(notice)).toBe(1);
  expect(await Announcement.countDocuments({ ...notice, ...noticeAudience(student) })).toBe(1);
  expect(await Announcement.countDocuments({ ...notice, ...noticeAudience(oid()) })).toBe(0);
  expect((await update(request(values, "PATCH"), { params })).status).toBe(409);
  expect((await archive(request({}, "DELETE"), { params })).status).toBe(409);
  expect((await Mark.findOne({ assessmentId: id }).lean())?.score).toBe(0);
});

it("allows only one winning revision when a draft races publication", async () => {
  actor = teacher;
  role = "teacher";
  const response = await createTest(request({ classId, title: "Concurrent test", localDate: "2024-03-02", localTime: "09:00", maxMarks: 20 }));
  const { id } = (await response.json()).data;
  const params = Promise.resolve({ id });
  const draft = (score: number, expectedRevision: number) => save(request({
    assessmentId: id, expectedRevision, entries: [{ studentId: String(student), score, resultState: "scored" }],
  }), { params });
  expect((await draft(7, 1)).status).toBe(409);
  expect((await attendance(request({ targetType: "assessment_session", targetId: id, localDate: "2024-03-02",
    state: "finalized", entries: [{ studentId: String(student), status: "late" }] }))).status).toBe(200);
  expect((await draft(7, 1)).status).toBe(200);
  const [write, release] = await Promise.all([draft(8, 2), publish(request({ expectedRevision: 2 }), { params })]);
  expect([write.status, release.status].sort()).toEqual([200, 409]);
  if (write.ok) expect((await publish(request({ expectedRevision: 3 }), { params })).status).toBe(200);
  const final = await Mark.findOne({ assessmentId: id }).lean();
  expect(final?.publishedAt).toBeTruthy();
  expect(await Announcement.countDocuments({ resultAssessmentId: id })).toBe(0);
  expect(final?.score).toBe(release.ok ? 7 : 8);
});

it("restricts staff account lifecycle to owners", async () => {
  const { Center } = await import("@/modules/organizations/models");
  const { POST } = await import("@/app/api/v1/people/route");
  const { PATCH, DELETE } = await import("@/app/api/v1/people/[id]/route");
  await Center.create({ _id: scope.centerId, organizationId: scope.organizationId, name: "Main", slug: "main" });
  const form = { displayName: "New Assistant", role: "staff", centerIds: [String(scope.centerId)] };
  const payload = { ...form, login: "helper.new" };
  actor = oid();
  role = "branch_admin";
  expect((await POST(request(payload))).status).toBe(403);
  role = "owner";
  const created = await POST(request(payload));
  expect(created.status).toBe(201);
  const { id } = (await created.json()).data;
  const params = Promise.resolve({ id });
  expect((await PATCH(request({ ...form, displayName: "Edited Assistant" }, "PATCH"), { params })).status).toBe(200);
  expect((await User.findById(id))?.displayName).toBe("Edited Assistant");
  role = "branch_admin";
  expect((await DELETE(request({}, "DELETE"), { params })).status).toBe(403);
  role = "owner";
  expect((await DELETE(request({}, "DELETE"), { params })).status).toBe(200);
  expect(await CenterAssignment.countDocuments({ userId: id, status: "active" })).toBe(0);
});

it("limits grade enrolment to this center and teacher lists to active rosters", async () => {
  const { StudentProfile } = await import("@/modules/users/models");
  const { GET } = await import("@/app/api/v1/students/route");
  const list = async () => (await (await GET(new Request("http://localhost/api"))).json()).data.students;
  role = "teacher";
  actor = teacher;
  for (const [grade, centerId] of [[10, scope.centerId], [6, scope.centerId], [10, oid()]] as const) {
    const userId = oid(), membershipId = oid();
    await CenterAssignment.create({ ...scope, centerId, userId, membershipId, role: "student" });
    await StudentProfile.create({ organizationId: scope.organizationId, userId, membershipId, grade,
      admissionNumber: String(userId), normalizedAdmissionNumber: String(userId), createdBy: teacher });
  }
  const subjectId = String((await Subject.findOne(scope))!._id);
  const body = { subjectId, grade: 10, title: "Grade enrolment" };
  expect((await createClass(request({ ...body, subjectId: String(oid()) }))).status).toBe(403);
  expect((await createClass(request(body))).status).toBe(201);
  expect(await list()).toHaveLength(0);
  const response = await createClass(request({ ...body, title: "Automatic", enrollGrade: true }));
  expect((await response.json()).data.enrolledCount).toBe(1);
  expect(await list()).toHaveLength(1);
  actor = oid();
  expect(await list()).toHaveLength(0);
});

it.each(["absent", "excused"])("uses %s from attendance, rejecting manual scores", async status => {
  role = "teacher";
  actor = teacher;
  const localDate = "2025-04-03";
  const response = await createTest(request({ classId, title: "Attendance " + status, localDate, localTime: "09:00", maxMarks: 10 }));
  const { id } = (await response.json()).data;
  const params = Promise.resolve({ id });
  const studentId = String(student);
  expect((await attendance(request({ targetType: "assessment_session", targetId: id, localDate,
    state: "finalized", entries: [{ studentId, status }] }))).status).toBe(200);
  expect((await save(request({ assessmentId: id, expectedRevision: 1,
    entries: [{ studentId, score: 5, resultState: "scored" }] }), { params })).status).toBe(409);
  expect((await publish(request({ expectedRevision: 1 }), { params })).status).toBe(200);
  expect(await Mark.findOne({ assessmentId: id }).lean()).toMatchObject({ resultState: status, score: null });
});

it("keeps study sessions private and validates dates", async () => {
  const api = await import("@/app/api/v1/self-studies/route");
  const get = () => api.GET(new Request("http://localhost/api"));
  const data = { course: "Science", minutes: 15, day: "2025-03-04", note: "Light" };
  role = "teacher";
  expect((await get()).status).toBe(403);
  role = "student";
  actor = student;
  expect((await api.POST(request({ ...data, day: "2099-01-01" }))).status).toBe(422);
  expect((await api.POST(request(data))).status).toBe(200);
  const [row] = (await (await get()).json()).data.entries;
  actor = oid();
  expect((await (await get()).json()).data.entries).toEqual([]);
  const edit = () => api.PATCH(request({ id: row._id, ...data, minutes: 20 }, "PATCH"));
  const remove = () => api.DELETE(request({ id: row._id }, "DELETE"));
  expect((await edit()).status).toBe(404);
  expect((await remove()).status).toBe(404);
  actor = student;
  expect((await edit()).status).toBe(200);
  expect((await remove()).status).toBe(200);
});

it("validates personal goals and isolates them by student", async () => {
  const api = await import("@/app/api/v1/self-studies/route");
  const read = async () => (await (await api.GET(new Request("http://localhost/api"))).json()).data.goal;
  const put = (hours: number, minutes: number) => api.PUT(request({ hours, minutes }, "PUT"));
  role = "teacher";
  expect((await put(1, 30)).status).toBe(403);
  role = "student";
  actor = student;
  expect((await put(0, 0)).status).toBe(422);
  expect((await put(24, 1)).status).toBe(422);
  expect((await put(1, 60)).status).toBe(422);
  expect((await put(1, 30)).status).toBe(200);
  expect(await read()).toBe(90);
  expect((await put(0, 10)).status).toBe(200);
  expect(await read()).toBe(10);
  actor = oid();
  expect(await read()).toBeNull();
});

it("shows only today's study time and the signed-in student's goal on Home", async () => {
  const api = await import("@/app/api/v1/self-studies/route");
  const summary = () => api.GET(new Request("http://localhost/api?summary=today"));
  role = "teacher";
  expect((await summary()).status).toBe(403);
  role = "student";
  actor = oid();
  const { today } = (await (await api.GET(new Request("http://localhost/api"))).json()).data;
  await api.PUT(request({ hours: 1, minutes: 30 }, "PUT"));
  for (const [course, day] of [["Science", today], ["English", today], ["Math", "2020-01-01"]]) {
    expect((await api.POST(request({ course, day, minutes: 15, note: "Private" }))).status).toBe(200);
  }
  expect((await (await summary()).json()).data).toEqual({ minutes: 30, goal: 90 });
  actor = oid();
  expect((await (await summary()).json()).data).toEqual({ minutes: 0, goal: null });
});

it("does not extend idle expiry during passive checks and rejects timed-out sessions", async () => {
  const { createSession, loadActiveSession } = await import("@/core/session");
  const { Session } = await import("@/modules/users/models");
  const { rawToken, session } = await createSession({ userId: String(staff) });
  const deadline = new Date(Date.now() + 30_000);
  await Session.updateOne({ _id: session._id }, {
    $set: { idleExpiresAt: deadline, lastSeenAt: new Date(Date.now() - 120_000) },
  });
  expect(await loadActiveSession(rawToken, false)).not.toBeNull();
  expect((await Session.findById(session._id))?.idleExpiresAt).toEqual(deadline);
  await Session.updateOne({ _id: session._id }, { $set: { idleExpiresAt: new Date(0) } });
  expect(await loadActiveSession(rawToken)).toBeNull();
  await Session.updateOne({ _id: session._id }, { $set: { idleExpiresAt: deadline, expiresAt: new Date(0) } });
  expect(await loadActiveSession(rawToken, false)).toBeNull();
});
