import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { Organization, Center } from "@/modules/organizations/models";
import { User, Membership, StudentProfile } from "@/modules/users/models";
import { Subject, ClassModel, Enrollment } from "@/modules/learning/models";
import { Assessment, AssessmentSession, Mark, DEFAULT_GRADE_BANDS } from "@/modules/assessments/models";
import { computeWeightedOverall } from "@/modules/reporting/calculations";

describe("Teacher privacy boundary (§2A)", () => {
  let replSet: MongoMemoryReplSet;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri(), { dbName: "newgen_lms_test" });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  });

  it("isolates Teacher A (8/10 = 80%) and Teacher B (2/10 = 20%) sharing center, subject, and student", async () => {
    const admin = await User.create({
      login: "owner.test",
      displayName: "Owner",
      passwordHash: "hash",
      status: "active",
    });
    const teacherA = await User.create({
      login: "teacher.a.test",
      displayName: "Teacher A",
      passwordHash: "hash",
      status: "active",
    });
    const teacherB = await User.create({
      login: "teacher.b.test",
      displayName: "Teacher B",
      passwordHash: "hash",
      status: "active",
    });
    const stuUser = await User.create({
      login: "stu.shared",
      displayName: "Shared Student",
      passwordHash: "hash",
      status: "active",
    });

    const org = await Organization.create({
      name: "Test Org",
      slug: "test-org",
      createdBy: admin._id,
    });
    const center = await Center.create({
      organizationId: org._id,
      name: "Main Center",
      slug: "main-center",
      isMain: true,
    });
    const stuMem = await Membership.create({
      organizationId: org._id,
      userId: stuUser._id,
      organizationRole: "student",
    });
    const studentProfile = await StudentProfile.create({
      organizationId: org._id,
      membershipId: stuMem._id,
      userId: stuUser._id,
      admissionNumber: "ADM-T1",
      normalizedAdmissionNumber: "ADM-T1",
      grade: 10,
      createdBy: admin._id,
    });
    const subject = await Subject.create({
      organizationId: org._id,
      centerId: center._id,
      name: "Mathematics",
      code: "MATH",
      normalizedCode: "MATH",
      grades: [10],
      createdBy: admin._id,
    });

    const classA = await ClassModel.create({
      organizationId: org._id,
      centerId: center._id,
      subjectId: subject._id,
      teacherOwnerId: teacherA._id,
      title: "Class A",
      slug: "class-a-1",
      grade: 10,
      createdBy: teacherA._id,
    });
    const classB = await ClassModel.create({
      organizationId: org._id,
      centerId: center._id,
      subjectId: subject._id,
      teacherOwnerId: teacherB._id,
      title: "Class B",
      slug: "class-b-1",
      grade: 10,
      createdBy: teacherB._id,
    });

    await Enrollment.create([
      {
        organizationId: org._id,
        centerId: center._id,
        classId: classA._id,
        teacherOwnerId: teacherA._id,
        studentId: studentProfile._id,
        createdBy: teacherA._id,
      },
      {
        organizationId: org._id,
        centerId: center._id,
        classId: classB._id,
        teacherOwnerId: teacherB._id,
        studentId: studentProfile._id,
        createdBy: teacherB._id,
      },
    ]);

    const assessA = await Assessment.create({
      organizationId: org._id,
      centerId: center._id,
      classId: classA._id,
      teacherOwnerId: teacherA._id,
      title: "Quiz A",
      slug: "quiz-a-1",
      scheduledAt: new Date(),
      localDate: "2026-12-25",
      maxMarks: 10,
      state: "published",
      gradingScale: DEFAULT_GRADE_BANDS,
      publishedAt: new Date(),
      createdBy: teacherA._id,
    });
    const sitA = await AssessmentSession.create({
      organizationId: org._id,
      centerId: center._id,
      classId: classA._id,
      assessmentId: assessA._id,
      teacherOwnerId: teacherA._id,
      startsAt: new Date(),
      localDate: "2026-12-25",
      maxMarks: 10,
      state: "published",
      publishedAt: new Date(),
    });
    await Mark.create({
      organizationId: org._id,
      centerId: center._id,
      teacherOwnerId: teacherA._id,
      classId: classA._id,
      assessmentId: assessA._id,
      assessmentSessionId: sitA._id,
      studentId: studentProfile._id,
      score: 8,
      resultState: "scored",
      maxMarksSnapshot: 10,
      publishedAt: new Date(),
    });

    const assessB = await Assessment.create({
      organizationId: org._id,
      centerId: center._id,
      classId: classB._id,
      teacherOwnerId: teacherB._id,
      title: "Quiz B",
      slug: "quiz-b-1",
      scheduledAt: new Date(),
      localDate: "2026-12-25",
      maxMarks: 10,
      state: "published",
      gradingScale: DEFAULT_GRADE_BANDS,
      publishedAt: new Date(),
      createdBy: teacherB._id,
    });
    const sitB = await AssessmentSession.create({
      organizationId: org._id,
      centerId: center._id,
      classId: classB._id,
      assessmentId: assessB._id,
      teacherOwnerId: teacherB._id,
      startsAt: new Date(),
      localDate: "2026-12-25",
      maxMarks: 10,
      state: "published",
      publishedAt: new Date(),
    });
    await Mark.create({
      organizationId: org._id,
      centerId: center._id,
      teacherOwnerId: teacherB._id,
      classId: classB._id,
      assessmentId: assessB._id,
      assessmentSessionId: sitB._id,
      studentId: studentProfile._id,
      score: 2,
      resultState: "scored",
      maxMarksSnapshot: 10,
      publishedAt: new Date(),
    });

    // Teacher A scope query -> sees ONLY 8/10 (80%)
    const marksA = await Mark.find({
      organizationId: org._id,
      centerId: center._id,
      teacherOwnerId: teacherA._id,
      studentId: studentProfile._id,
      publishedAt: { $ne: null },
    }).lean();
    const overallA = computeWeightedOverall(
      marksA.map((m) => ({ score: m.score, maxMarks: m.maxMarksSnapshot, resultState: m.resultState }))
    );
    expect(marksA).toHaveLength(1);
    expect(overallA.percentage).toBe(80);

    // Teacher B scope query -> sees ONLY 2/10 (20%)
    const marksB = await Mark.find({
      organizationId: org._id,
      centerId: center._id,
      teacherOwnerId: teacherB._id,
      studentId: studentProfile._id,
      publishedAt: { $ne: null },
    }).lean();
    const overallB = computeWeightedOverall(
      marksB.map((m) => ({ score: m.score, maxMarks: m.maxMarksSnapshot, resultState: m.resultState }))
    );
    expect(marksB).toHaveLength(1);
    expect(overallB.percentage).toBe(20);

    // Direct lookup of B's class using A's scope returns null (404)
    const crossRead = await ClassModel.findOne({
      _id: classB._id,
      organizationId: org._id,
      centerId: center._id,
      teacherOwnerId: teacherA._id,
    }).lean();
    expect(crossRead).toBeNull();

    // Student sees BOTH published results
    const studentMarks = await Mark.find({
      organizationId: org._id,
      centerId: center._id,
      studentId: studentProfile._id,
      publishedAt: { $ne: null },
    }).lean();
    expect(studentMarks).toHaveLength(2);
    const studentOverall = computeWeightedOverall(
      studentMarks.map((m) => ({
        score: m.score,
        maxMarks: m.maxMarksSnapshot,
        resultState: m.resultState,
      }))
    );
    expect(studentOverall.percentage).toBe(50);
  });
});
