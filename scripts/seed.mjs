import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import fs from "fs";

function loadEnv() {
  if (fs.existsSync(".env.local")) {
    for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      const v = t.slice(i + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

loadEnv();
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "newgen_lms_v1";
const seedPassword = process.env.SEED_DEFAULT_PASSWORD;

if (!uri || !seedPassword) {
  console.error("Set MONGODB_URI and SEED_DEFAULT_PASSWORD in environment to seed dev data.");
  process.exit(1);
}

const DEFAULT_GRADE_BANDS = [
  { label: "A", minPercent: 75, maxPercent: 100 },
  { label: "B", minPercent: 65, maxPercent: 74.999 },
  { label: "C", minPercent: 55, maxPercent: 64.999 },
  { label: "S", minPercent: 35, maxPercent: 54.999 },
  { label: "W", minPercent: 0, maxPercent: 34.999 },
];

function gradeFor(score, maxMarks) {
  if (score === null || score === undefined || maxMarks <= 0) return "";
  const pct = (100 * score) / maxMarks;
  const band = DEFAULT_GRADE_BANDS.find((b) => pct >= b.minPercent && pct <= b.maxPercent);
  return band ? band.label : "";
}

async function upsertUser(db, login, displayName, passwordHash, extras = {}) {
  const existing = await db.collection("users").findOne({ login });
  if (existing) {
    await db.collection("users").updateOne(
      { _id: existing._id },
      { $set: { displayName, status: "active", mustChangePassword: false, ...extras, updatedAt: new Date() } }
    );
    return existing._id;
  }
  const now = new Date();
  const res = await db.collection("users").insertOne({
    login,
    displayName,
    passwordHash,
    platformRole: extras.platformRole || "none",
    email: extras.email,
    phone: extras.phone,
    status: "active",
    mustChangePassword: false,
    authVersion: 1,
    failedLoginAttempts: 0,
    preferences: { largeText: false, compactMode: false, seasonalAnimation: false },
    createdAt: now,
    updatedAt: now,
  });
  return res.insertedId;
}

async function ensureOrg(db, slug, name, createdBy) {
  const existing = await db.collection("organizations").findOne({ slug });
  if (existing) return existing._id;
  const now = new Date();
  const res = await db.collection("organizations").insertOne({
    name,
    slug,
    status: "active",
    createdBy,
    createdAt: now,
    updatedAt: now,
  });
  return res.insertedId;
}

async function ensureCenter(db, organizationId, slug, name, isMain, address, phone) {
  const existing = await db.collection("centers").findOne({ organizationId, slug });
  if (existing) return existing._id;
  const now = new Date();
  const res = await db.collection("centers").insertOne({
    organizationId,
    name,
    slug,
    isMain,
    timezone: "Asia/Colombo",
    address,
    phone,
    status: "active",
    createdAt: now,
    updatedAt: now,
  });
  if (isMain) {
    await db.collection("organizations").updateOne({ _id: organizationId }, { $set: { mainCenterId: res.insertedId } });
  }
  return res.insertedId;
}

async function ensureMembershipAndCenters(db, organizationId, userId, orgRole, centerIds, centerRole = orgRole) {
  await db.collection("memberships").updateOne(
    { organizationId, userId },
    {
      $setOnInsert: {
        organizationId,
        userId,
        organizationRole: orgRole,
        status: "active",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );
  const mem = await db.collection("memberships").findOne({ organizationId, userId });
  for (const cid of centerIds) {
    await db.collection("centerAssignments").updateOne(
      { centerId: cid, membershipId: mem._id, role: centerRole },
      {
        $setOnInsert: {
          organizationId,
          centerId: cid,
          membershipId: mem._id,
          userId,
          role: centerRole,
          status: "active",
          permissionOverrides: { allow: [], deny: [] },
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );
  }
  return mem._id;
}

async function ensureSubject(db, organizationId, centerId, code, name, grades, description, createdBy) {
  const normalizedCode = code.trim().toUpperCase();
  await db.collection("subjects").updateOne(
    { centerId, normalizedCode },
    {
      $setOnInsert: {
        organizationId,
        centerId,
        name,
        code: normalizedCode,
        normalizedCode,
        grades,
        description,
        status: "active",
        createdBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );
  const doc = await db.collection("subjects").findOne({ centerId, normalizedCode });
  return doc._id;
}

async function ensureStudent(db, organizationId, centerId, hash, createdBy, s) {
  const userId = await upsertUser(db, s.login, s.name, hash, {
    phone: s.phone,
  });
  const memId = await ensureMembershipAndCenters(db, organizationId, userId, "student", [centerId]);
  await db.collection("studentProfiles").updateOne(
    { organizationId, membershipId: memId },
    {
      $setOnInsert: {
        organizationId,
        membershipId: memId,
        userId,
        admissionNumber: s.adm,
        normalizedAdmissionNumber: s.adm.toUpperCase(),
        grade: s.grade,
        guardianName: s.guardian,
        guardianPhone: s.guardianPhone,
        status: "active",
        createdBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );
  const profile = await db.collection("studentProfiles").findOne({ organizationId, membershipId: memId });
  return profile._id;
}

async function ensureClass(db, cfg) {
  await db.collection("classes").updateOne(
    { centerId: cfg.centerId, slug: cfg.slug },
    {
      $setOnInsert: {
        organizationId: cfg.organizationId,
        centerId: cfg.centerId,
        subjectId: cfg.subjectId,
        teacherOwnerId: cfg.teacherOwnerId,
        title: cfg.title,
        slug: cfg.slug,
        grade: cfg.grade,
        term: cfg.term || "2026 Term 1",
        room: cfg.room || "",
        schedule: cfg.schedule,
        specialDates: [],
        rankingsEnabled: Boolean(cfg.rankingsEnabled),
        status: "active",
        createdBy: cfg.teacherOwnerId,
        revision: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );
  const cls = await db.collection("classes").findOne({ centerId: cfg.centerId, slug: cfg.slug });
  for (const studentId of cfg.studentIds) {
    await db.collection("enrollments").updateOne(
      { classId: cls._id, studentId, status: "active" },
      {
        $setOnInsert: {
          organizationId: cfg.organizationId,
          centerId: cfg.centerId,
          classId: cls._id,
          teacherOwnerId: cfg.teacherOwnerId,
          studentId,
          joinedAt: new Date("2026-11-01T08:00:00.000Z"),
          status: "active",
          createdBy: cfg.teacherOwnerId,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );
  }
  return cls;
}

async function ensureAssessmentWithMarks(db, cfg) {
  const scheduledAt = new Date(`${cfg.localDate}T09:00:00.000Z`);
  await db.collection("assessments").updateOne(
    { centerId: cfg.cls.centerId, slug: cfg.slug },
    {
      $setOnInsert: {
        organizationId: cfg.cls.organizationId,
        centerId: cfg.cls.centerId,
        classId: cfg.cls._id,
        teacherOwnerId: cfg.cls.teacherOwnerId,
        title: cfg.title,
        type: cfg.type || "test",
        slug: cfg.slug,
        scheduledAt,
        localDate: cfg.localDate,
        maxMarks: cfg.maxMarks,
        state: cfg.state,
        gradingScale: DEFAULT_GRADE_BANDS,
        gradingPolicyVersion: 1,
        publishedAt: cfg.state === "published" ? scheduledAt : null,
        createdBy: cfg.cls.teacherOwnerId,
        revision: 1,
        createdAt: scheduledAt,
        updatedAt: scheduledAt,
      },
    },
    { upsert: true }
  );
  const assess = await db.collection("assessments").findOne({
    centerId: cfg.cls.centerId,
    slug: cfg.slug,
  });

  await db.collection("assessmentSessions").updateOne(
    { assessmentId: assess._id, attempt: 1 },
    {
      $setOnInsert: {
        organizationId: cfg.cls.organizationId,
        centerId: cfg.cls.centerId,
        classId: cfg.cls._id,
        assessmentId: assess._id,
        teacherOwnerId: cfg.cls.teacherOwnerId,
        attempt: 1,
        label: "Main sitting",
        startsAt: scheduledAt,
        localDate: cfg.localDate,
        maxMarks: cfg.maxMarks,
        state: cfg.state,
        publishedAt: cfg.state === "published" ? scheduledAt : null,
        rosterStudentIds: cfg.entries.map((e) => e.studentId),
        revision: 1,
        createdAt: scheduledAt,
        updatedAt: scheduledAt,
      },
    },
    { upsert: true }
  );
  const sitting = await db.collection("assessmentSessions").findOne({
    assessmentId: assess._id,
    attempt: 1,
  });

  for (const e of cfg.entries) {
    const score = e.resultState === "scored" ? e.score : null;
    await db.collection("marks").updateOne(
      { assessmentSessionId: sitting._id, studentId: e.studentId },
      {
        $setOnInsert: {
          organizationId: cfg.cls.organizationId,
          centerId: cfg.cls.centerId,
          teacherOwnerId: cfg.cls.teacherOwnerId,
          classId: cfg.cls._id,
          assessmentId: assess._id,
          assessmentSessionId: sitting._id,
          studentId: e.studentId,
          score,
          resultState: e.resultState,
          maxMarksSnapshot: cfg.maxMarks,
          gradeLabelSnapshot: e.resultState === "scored" ? gradeFor(score, cfg.maxMarks) : "",
          remarks: e.remarks || "",
          enteredBy: cfg.cls.teacherOwnerId,
          revision: 1,
          publishedAt: cfg.state === "published" ? scheduledAt : null,
          createdAt: scheduledAt,
          updatedAt: scheduledAt,
        },
      },
      { upsert: true }
    );
  }
}

async function ensureAttendanceSession(db, cls, localDate, state, entries) {
  const startsAt = new Date(`${localDate}T10:00:00.000Z`);
  await db.collection("attendanceSessions").updateOne(
    { targetType: "class", classId: cls._id, assessmentSessionId: null, occurrenceKey: localDate },
    {
      $setOnInsert: {
        organizationId: cls.organizationId,
        centerId: cls.centerId,
        teacherOwnerId: cls.teacherOwnerId,
        targetType: "class",
        classId: cls._id,
        assessmentSessionId: null,
        occurrenceKey: localDate,
        startsAt,
        localDate,
        state,
        revision: 1,
        finalizedBy: state === "finalized" ? cls.teacherOwnerId : null,
        finalizedAt: state === "finalized" ? startsAt : null,
        createdBy: cls.teacherOwnerId,
        createdAt: startsAt,
        updatedAt: startsAt,
      },
    },
    { upsert: true }
  );
  const sess = await db.collection("attendanceSessions").findOne({
    targetType: "class",
    classId: cls._id,
    assessmentSessionId: null,
    occurrenceKey: localDate,
  });

  for (const e of entries) {
    await db.collection("attendanceEntries").updateOne(
      { sessionId: sess._id, studentId: e.studentId },
      {
        $setOnInsert: {
          organizationId: cls.organizationId,
          centerId: cls.centerId,
          teacherOwnerId: cls.teacherOwnerId,
          sessionId: sess._id,
          studentId: e.studentId,
          status: e.status,
          note: e.note || "",
          markedBy: cls.teacherOwnerId,
          markedAt: startsAt,
          createdAt: startsAt,
          updatedAt: startsAt,
        },
      },
      { upsert: true }
    );
  }
}

async function ensureAnnouncement(db, cfg) {
  const existing = await db.collection("announcements").findOne({
    title: cfg.title,
    scope: cfg.scope,
    organizationId: cfg.organizationId ?? null,
  });
  if (existing) return;
  const now = cfg.publishedAt || new Date();
  await db.collection("announcements").insertOne({
    organizationId: cfg.organizationId ?? null,
    centerId: cfg.centerId ?? null,
    classId: cfg.classId ?? null,
    teacherOwnerId: cfg.teacherOwnerId ?? null,
    scope: cfg.scope,
    audience: cfg.audience || ["all"],
    title: cfg.title,
    body: cfg.body,
    authorId: cfg.authorId,
    state: "published",
    publishedAt: now,
    expiresAt: null,
    readByUserIds: [],
    createdAt: now,
    updatedAt: now,
  });
}

async function run() {
  await mongoose.connect(uri, { dbName });
  const db = mongoose.connection.db;
  if (!db) throw new Error("No DB handle");

  const hash = await bcrypt.hash(seedPassword, 10);

  // 1. Core accounts (exact logins requested)
  const superId = await upsertUser(db, "superadmin", "Platform Super Admin", hash, {
    platformRole: "super_admin",
    email: "admin@newgenlms.lk",
  });
  const ownerGreenId = await upsertUser(db, "owner.green", "Nimal Perera", hash, {
    email: "nimal@greenvalley.lk",
    phone: "077 234 5678",
  });
  const teacherAId = await upsertUser(db, "teacher.a", "Kamani Silva", hash, {
    email: "kamani@greenvalley.lk",
    phone: "071 345 6789",
  });
  const teacherBId = await upsertUser(db, "teacher.b", "Ruwan Fernando", hash, {
    email: "ruwan@greenvalley.lk",
    phone: "076 456 7890",
  });
  const branchKandyId = await upsertUser(db, "branch.kandy", "Sunethra Jayasooriya", hash, {
    email: "sunethra@greenvalley.lk",
    phone: "077 889 1122",
  });
  const staffColomboId = await upsertUser(db, "staff.colombo", "Mahesh Bandara", hash, {
    email: "mahesh@greenvalley.lk",
    phone: "075 334 9988",
  });
  const ownerLankaId = await upsertUser(db, "owner.lanka", "Anura Wickrama", hash, {
    email: "anura@lankascholars.lk",
    phone: "071 998 7766",
  });

  // 2. Organizations & Centers
  const greenOrgId = await ensureOrg(db, "green-valley-academy", "Green Valley Academy", superId);
  const colomboCenterId = await ensureCenter(
    db,
    greenOrgId,
    "colombo-main",
    "Colombo Main Center",
    true,
    "42 High Level Road, Nugegoda",
    "011 281 4455"
  );
  const kandyCenterId = await ensureCenter(
    db,
    greenOrgId,
    "kandy-branch",
    "Kandy Branch",
    false,
    "118 Peradeniya Road, Kandy",
    "081 222 3344"
  );
  const galleCenterId = await ensureCenter(
    db,
    greenOrgId,
    "galle-center",
    "Galle Study Center",
    false,
    "25 Wakwella Road, Galle",
    "091 224 5566"
  );

  // Separate unrelated organization (multi-tenant isolation)
  const lankaOrgId = await ensureOrg(db, "lanka-scholars-institute", "Lanka Scholars Institute", superId);
  const kurunegalaCenterId = await ensureCenter(
    db,
    lankaOrgId,
    "kurunegala-main",
    "Kurunegala Main Center",
    true,
    "14 Colombo Road, Kurunegala",
    "037 222 7788"
  );

  // 3. Memberships & Center Assignments
  await ensureMembershipAndCenters(db, greenOrgId, ownerGreenId, "owner", [colomboCenterId, kandyCenterId, galleCenterId]);
  await ensureMembershipAndCenters(db, greenOrgId, teacherAId, "teacher", [colomboCenterId, kandyCenterId]);
  await ensureMembershipAndCenters(db, greenOrgId, teacherBId, "teacher", [colomboCenterId]);
  await ensureMembershipAndCenters(db, greenOrgId, branchKandyId, "branch_admin", [kandyCenterId]);
  await ensureMembershipAndCenters(db, greenOrgId, staffColomboId, "staff", [colomboCenterId]);
  await ensureMembershipAndCenters(db, lankaOrgId, ownerLankaId, "owner", [kurunegalaCenterId]);

  // 4. Subjects (Colombo Main & Kandy Branch)
  const mathColombo = await ensureSubject(db, greenOrgId, colomboCenterId, "MATH", "Mathematics", [6, 7, 8, 9, 10, 11], "O/L Core Mathematics", ownerGreenId);
  const sciColombo = await ensureSubject(db, greenOrgId, colomboCenterId, "SCI", "Science", [6, 7, 8, 9, 10, 11], "O/L General Science", ownerGreenId);
  await ensureSubject(db, greenOrgId, colomboCenterId, "ENG", "English Language", [6, 7, 8, 9, 10, 11], "English comprehension and grammar", ownerGreenId);
  await ensureSubject(db, greenOrgId, colomboCenterId, "ICT", "ICT", [10, 11], "Information & Communication Technology", ownerGreenId);
  await ensureSubject(db, greenOrgId, colomboCenterId, "HIST", "History", [6, 7, 8, 9, 10, 11], "Sri Lankan and World History", ownerGreenId);
  await ensureSubject(db, greenOrgId, colomboCenterId, "SIN", "Sinhala Language", [6, 7, 8, 9, 10, 11], "Sinhala language & literature", ownerGreenId);

  const mathKandy = await ensureSubject(db, greenOrgId, kandyCenterId, "MATH", "Mathematics", [10, 11], "O/L Mathematics — Kandy", ownerGreenId);
  await ensureSubject(db, greenOrgId, kandyCenterId, "SCI", "Science", [10, 11], "O/L Science — Kandy", ownerGreenId);

  // 5. Realistic Sri Lankan Students (keeping student.1 = Kasun Jayasinghe / ADM-1001)
  const stu1 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, ownerGreenId, {
    login: "student.1", name: "Kasun Jayasinghe", adm: "ADM-1001", grade: 10, guardian: "Ranjith Jayasinghe", guardianPhone: "077 111 2233",
  });
  const stu2 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, teacherAId, {
    login: "student.2", name: "Nethmi Perera", adm: "ADM-1002", grade: 10, guardian: "Samantha Perera", guardianPhone: "071 222 3344",
  });
  const stu3 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, teacherAId, {
    login: "student.3", name: "Kavindu Wijesinghe", adm: "ADM-1003", grade: 10, guardian: "Priyantha Wijesinghe", guardianPhone: "076 333 4455",
  });
  const stu4 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, teacherAId, {
    login: "student.4", name: "Tharushi Senanayake", adm: "ADM-1004", grade: 10, guardian: "Chamila Senanayake", guardianPhone: "077 444 5566",
  });
  const stu5 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, teacherBId, {
    login: "student.5", name: "Chamod Dissanayake", adm: "ADM-1005", grade: 10, guardian: "Lalith Dissanayake", guardianPhone: "071 555 6677",
  });
  const stu6 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, teacherBId, {
    login: "student.6", name: "Dilini Rajapaksa", adm: "ADM-1006", grade: 10, guardian: "Nirosha Rajapaksa", guardianPhone: "075 666 7788",
  });
  const stu7 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, teacherAId, {
    login: "student.7", name: "Pasindu Gunasekara", adm: "ADM-1007", grade: 11, guardian: "Upul Gunasekara", guardianPhone: "077 777 8899",
  });
  const stu8 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, teacherAId, {
    login: "student.8", name: "Hiruni Wickramasinghe", adm: "ADM-1008", grade: 11, guardian: "Mala Wickramasinghe", guardianPhone: "071 888 9900",
  });
  const stu9 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, teacherAId, {
    login: "student.9", name: "Sachini Karunaratne", adm: "ADM-1009", grade: 11, guardian: "Sarath Karunaratne", guardianPhone: "076 999 0011",
  });
  const stu10 = await ensureStudent(db, greenOrgId, colomboCenterId, hash, teacherAId, {
    login: "student.10", name: "Ashan Ratnayake", adm: "ADM-1010", grade: 11, guardian: "Kanthi Ratnayake", guardianPhone: "077 101 2020",
  });
  const stu11 = await ensureStudent(db, greenOrgId, kandyCenterId, hash, teacherAId, {
    login: "student.11", name: "Oshadi Jayawardena", adm: "ADM-1011", grade: 10, guardian: "Bandula Jayawardena", guardianPhone: "071 303 4040",
  });
  const stu12 = await ensureStudent(db, greenOrgId, kandyCenterId, hash, teacherAId, {
    login: "student.12", name: "Ravindu Amarasinghe", adm: "ADM-1012", grade: 10, guardian: "Deepa Amarasinghe", guardianPhone: "077 505 6060",
  });

  // 6. Classes (Strict teacher ownership — Teacher A and B share Colombo, MATH, and student.1)
  const clsMathA10 = await ensureClass(db, {
    organizationId: greenOrgId,
    centerId: colomboCenterId,
    subjectId: mathColombo,
    teacherOwnerId: teacherAId,
    slug: "grade-10-math-a",
    title: "Grade 10 Maths — Ms. Kamani",
    grade: 10,
    room: "Hall A",
    schedule: [
      { dayOfWeek: 1, startTime: "15:30", endTime: "17:00" },
      { dayOfWeek: 3, startTime: "15:30", endTime: "17:00" },
    ],
    studentIds: [stu1, stu2, stu3, stu4, stu5, stu6],
  });

  const clsMathA11 = await ensureClass(db, {
    organizationId: greenOrgId,
    centerId: colomboCenterId,
    subjectId: mathColombo,
    teacherOwnerId: teacherAId,
    slug: "grade-11-math-a",
    title: "Grade 11 Maths Revision — Ms. Kamani",
    grade: 11,
    room: "Hall A",
    schedule: [
      { dayOfWeek: 2, startTime: "15:30", endTime: "17:30" },
      { dayOfWeek: 4, startTime: "15:30", endTime: "17:30" },
    ],
    studentIds: [stu7, stu8, stu9, stu10],
  });

  const clsMathAKandy = await ensureClass(db, {
    organizationId: greenOrgId,
    centerId: kandyCenterId,
    subjectId: mathKandy,
    teacherOwnerId: teacherAId,
    slug: "grade-10-math-kandy",
    title: "Grade 10 Maths — Kandy Batch",
    grade: 10,
    room: "Room K1",
    schedule: [{ dayOfWeek: 6, startTime: "09:00", endTime: "11:00" }],
    studentIds: [stu11, stu12],
  });

  const clsMathB10 = await ensureClass(db, {
    organizationId: greenOrgId,
    centerId: colomboCenterId,
    subjectId: mathColombo,
    teacherOwnerId: teacherBId,
    slug: "grade-10-math-b",
    title: "Grade 10 Maths — Mr. Ruwan",
    grade: 10,
    room: "Hall B",
    schedule: [{ dayOfWeek: 5, startTime: "16:00", endTime: "17:30" }],
    studentIds: [stu1, stu5, stu6],
  });

  const clsSciB10 = await ensureClass(db, {
    organizationId: greenOrgId,
    centerId: colomboCenterId,
    subjectId: sciColombo,
    teacherOwnerId: teacherBId,
    slug: "grade-10-science-b",
    title: "Grade 10 Science — Mr. Ruwan",
    grade: 10,
    room: "Science Lab 1",
    schedule: [{ dayOfWeek: 6, startTime: "14:00", endTime: "15:30" }],
    studentIds: [stu1, stu2, stu5, stu6],
  });

  // 7. Assessments & Marks
  // Teacher A — Grade 10 Maths (student.1 gets 8/10 = 80% on Quiz A)
  await ensureAssessmentWithMarks(db, {
    cls: clsMathA10,
    slug: "math-quiz-a",
    title: "Algebra Quiz A",
    type: "quiz",
    localDate: "2026-12-08",
    maxMarks: 10,
    state: "published",
    entries: [
      { studentId: stu1, resultState: "scored", score: 8, remarks: "Well done" },
      { studentId: stu2, resultState: "scored", score: 9, remarks: "Excellent" },
      { studentId: stu3, resultState: "scored", score: 6 },
      { studentId: stu4, resultState: "scored", score: 7.5 },
      { studentId: stu5, resultState: "absent", score: null },
      { studentId: stu6, resultState: "scored", score: 0, remarks: "Needs revision" },
    ],
  });

  await ensureAssessmentWithMarks(db, {
    cls: clsMathA10,
    slug: "linear-equations-test-a",
    title: "Linear Equations Unit Test",
    type: "test",
    localDate: "2026-12-18",
    maxMarks: 50,
    state: "published",
    entries: [
      { studentId: stu1, resultState: "scored", score: 42, remarks: "Strong working steps" },
      { studentId: stu2, resultState: "scored", score: 46 },
      { studentId: stu3, resultState: "scored", score: 31 },
      { studentId: stu4, resultState: "scored", score: 38 },
      { studentId: stu5, resultState: "scored", score: 29 },
      { studentId: stu6, resultState: "excused", score: null, remarks: "Medical leave" },
    ],
  });

  await ensureAssessmentWithMarks(db, {
    cls: clsMathA10,
    slug: "term-1-midterm-paper-a",
    title: "Term 1 Mid-Term Paper",
    type: "exam",
    localDate: "2026-12-26",
    maxMarks: 100,
    state: "draft",
    entries: [
      { studentId: stu1, resultState: "scored", score: 78 },
      { studentId: stu2, resultState: "scored", score: 86 },
      { studentId: stu3, resultState: "unmarked", score: null },
      { studentId: stu4, resultState: "unmarked", score: null },
      { studentId: stu5, resultState: "unmarked", score: null },
      { studentId: stu6, resultState: "unmarked", score: null },
    ],
  });

  // Teacher A — Grade 11 Maths
  await ensureAssessmentWithMarks(db, {
    cls: clsMathA11,
    slug: "quadratic-functions-test-11",
    title: "Quadratic Functions Test",
    type: "test",
    localDate: "2026-12-15",
    maxMarks: 50,
    state: "published",
    entries: [
      { studentId: stu7, resultState: "scored", score: 44 },
      { studentId: stu8, resultState: "scored", score: 39 },
      { studentId: stu9, resultState: "scored", score: 33 },
      { studentId: stu10, resultState: "scored", score: 41 },
    ],
  });

  // Teacher A — Kandy Batch
  await ensureAssessmentWithMarks(db, {
    cls: clsMathAKandy,
    slug: "kandy-algebra-quiz-1",
    title: "Kandy Algebra Quiz 1",
    type: "quiz",
    localDate: "2026-12-19",
    maxMarks: 20,
    state: "published",
    entries: [
      { studentId: stu11, resultState: "scored", score: 17 },
      { studentId: stu12, resultState: "scored", score: 14 },
    ],
  });

  // Teacher B — Grade 10 Maths (student.1 gets 2/10 = 20% on Quiz B)
  await ensureAssessmentWithMarks(db, {
    cls: clsMathB10,
    slug: "math-quiz-b",
    title: "Algebra Quiz B",
    type: "quiz",
    localDate: "2026-12-09",
    maxMarks: 10,
    state: "published",
    entries: [
      { studentId: stu1, resultState: "scored", score: 2, remarks: "Review signs" },
      { studentId: stu5, resultState: "scored", score: 7 },
      { studentId: stu6, resultState: "scored", score: 8 },
    ],
  });

  await ensureAssessmentWithMarks(db, {
    cls: clsMathB10,
    slug: "geometry-quick-test-b",
    title: "Geometry Quick Test",
    type: "test",
    localDate: "2026-12-19",
    maxMarks: 40,
    state: "published",
    entries: [
      { studentId: stu1, resultState: "scored", score: 26 },
      { studentId: stu5, resultState: "scored", score: 30 },
      { studentId: stu6, resultState: "scored", score: 35 },
    ],
  });

  // Teacher B — Grade 10 Science
  await ensureAssessmentWithMarks(db, {
    cls: clsSciB10,
    slug: "cells-tissues-quiz-b",
    title: "Cells & Tissues Quiz",
    type: "quiz",
    localDate: "2026-12-20",
    maxMarks: 20,
    state: "published",
    entries: [
      { studentId: stu1, resultState: "scored", score: 16 },
      { studentId: stu2, resultState: "scored", score: 18 },
      { studentId: stu5, resultState: "absent", score: null },
      { studentId: stu6, resultState: "scored", score: 15 },
    ],
  });

  // 8. Attendance Sessions
  await ensureAttendanceSession(db, clsMathA10, "2026-12-14", "finalized", [
    { studentId: stu1, status: "present" },
    { studentId: stu2, status: "present" },
    { studentId: stu3, status: "late", note: "Bus delay" },
    { studentId: stu4, status: "present" },
    { studentId: stu5, status: "absent" },
    { studentId: stu6, status: "present" },
  ]);
  await ensureAttendanceSession(db, clsMathA10, "2026-12-16", "finalized", [
    { studentId: stu1, status: "present" },
    { studentId: stu2, status: "present" },
    { studentId: stu3, status: "present" },
    { studentId: stu4, status: "present" },
    { studentId: stu5, status: "present" },
    { studentId: stu6, status: "excused", note: "Family event" },
  ]);
  await ensureAttendanceSession(db, clsMathA10, "2026-12-21", "finalized", [
    { studentId: stu1, status: "late" },
    { studentId: stu2, status: "present" },
    { studentId: stu3, status: "present" },
    { studentId: stu4, status: "absent" },
    { studentId: stu5, status: "present" },
    { studentId: stu6, status: "present" },
  ]);

  await ensureAttendanceSession(db, clsMathB10, "2026-12-18", "finalized", [
    { studentId: stu1, status: "present" },
    { studentId: stu5, status: "present" },
    { studentId: stu6, status: "absent" },
  ]);
  await ensureAttendanceSession(db, clsSciB10, "2026-12-19", "finalized", [
    { studentId: stu1, status: "present" },
    { studentId: stu2, status: "present" },
    { studentId: stu5, status: "absent" },
    { studentId: stu6, status: "present" },
  ]);

  // 9. Announcements
  await ensureAnnouncement(db, {
    scope: "platform",
    title: "Newgen LMS v1.2.0 is live",
    body: "Welcome to Newgen LMS v1.2.0. All centers, classes, attendance, and marks are now ready for Term 1.",
    authorId: superId,
    publishedAt: new Date("2026-12-15T06:00:00.000Z"),
  });
  await ensureAnnouncement(db, {
    organizationId: greenOrgId,
    scope: "organization",
    title: "Duruthu Poya Day Holiday",
    body: "All Green Valley Academy centers (Colombo Main, Kandy Branch, and Galle) will be closed on the upcoming Poya Day. Regular classes resume the next day.",
    authorId: ownerGreenId,
    publishedAt: new Date("2026-12-20T08:00:00.000Z"),
  });
  await ensureAnnouncement(db, {
    organizationId: greenOrgId,
    centerId: colomboCenterId,
    scope: "center",
    title: "Term 1 Parent–Teacher Meeting",
    body: "Colombo Main Center will hold Term 1 progress discussions on Saturday 9 January 2027 from 9:00 AM to 12:30 PM.",
    authorId: ownerGreenId,
    publishedAt: new Date("2026-12-22T09:00:00.000Z"),
  });
  await ensureAnnouncement(db, {
    organizationId: greenOrgId,
    centerId: colomboCenterId,
    classId: clsMathA10._id,
    teacherOwnerId: teacherAId,
    scope: "class",
    title: "Bring past papers on Monday",
    body: "Please bring the 2023 and 2024 O/L Mathematics Part I papers for guided revision.",
    authorId: teacherAId,
    publishedAt: new Date("2026-12-23T11:00:00.000Z"),
  });

  // 10. Sample Audit Events (only if empty)
  const auditCount = await db.collection("auditEvents").countDocuments({ organizationId: greenOrgId });
  if (auditCount === 0) {
    await db.collection("auditEvents").insertMany([
      {
        actorUserId: ownerGreenId,
        actorRole: "owner",
        organizationId: greenOrgId,
        centerId: colomboCenterId,
        action: "center.create",
        resourceType: "center",
        resourceId: kandyCenterId.toString(),
        outcome: "success",
        requestId: "seed-001",
        metadata: { name: "Kandy Branch" },
        createdAt: new Date("2026-12-01T08:00:00.000Z"),
      },
      {
        actorUserId: teacherAId,
        actorRole: "teacher",
        organizationId: greenOrgId,
        centerId: colomboCenterId,
        action: "marks.publish",
        resourceType: "assessment",
        resourceId: "linear-equations-test-a",
        outcome: "success",
        requestId: "seed-002",
        metadata: { studentCount: 6 },
        createdAt: new Date("2026-12-18T14:30:00.000Z"),
      },
      {
        actorUserId: teacherBId,
        actorRole: "teacher",
        organizationId: greenOrgId,
        centerId: colomboCenterId,
        action: "attendance.finalize",
        resourceType: "attendanceSession",
        resourceId: "2026-12-19",
        outcome: "success",
        requestId: "seed-003",
        metadata: { class: "Grade 10 Science — Mr. Ruwan" },
        createdAt: new Date("2026-12-19T10:30:00.000Z"),
      },
    ]);
  }

  console.log(`Realistic Sri Lankan dev seed completed on "${dbName}".`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
