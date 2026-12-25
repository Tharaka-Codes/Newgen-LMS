import mongoose from "mongoose";
import fs from "fs";

function loadEnv() {
  if (fs.existsSync(".env.local")) {
    const lines = fs.readFileSync(".env.local", "utf8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx === -1) continue;
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

loadEnv();
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "newgen_lms";
if (!uri) {
  console.error("MONGODB_URI is required.");
  process.exit(1);
}

async function run() {
  await mongoose.connect(uri, { dbName });
  const db = mongoose.connection.db;
  if (!db) throw new Error("No DB handle");

  const specs = [
    ["users", { login: 1 }, { unique: true }],
    ["organizations", { slug: 1 }, { unique: true }],
    ["centers", { organizationId: 1, slug: 1 }, { unique: true }],
    ["memberships", { organizationId: 1, userId: 1 }, { unique: true }],
    ["centerAssignments", { centerId: 1, membershipId: 1, role: 1 }, { unique: true }],
    ["studentProfiles", { organizationId: 1, membershipId: 1 }, { unique: true }],
    ["subjects", { centerId: 1, normalizedCode: 1 }, { unique: true }],
    ["classes", { centerId: 1, slug: 1 }, { unique: true }],
    ["classes", { organizationId: 1, centerId: 1, teacherOwnerId: 1, status: 1, _id: 1 }, {}],
    ["assessments", { centerId: 1, slug: 1 }, { unique: true }],
    ["assessments", { organizationId: 1, centerId: 1, teacherOwnerId: 1, scheduledAt: -1 }, {}],
    ["assessmentSessions", { assessmentId: 1, attempt: 1 }, { unique: true }],
    ["attendanceEntries", { sessionId: 1, studentId: 1 }, { unique: true }],
    ["marks", { assessmentSessionId: 1, studentId: 1 }, { unique: true }],
    ["sessions", { tokenDigest: 1 }, { unique: true }],
    ["sessions", { expiresAt: 1 }, { expireAfterSeconds: 0 }],
    ["setupTokens", { digest: 1 }, { unique: true }],
    ["setupTokens", { expiresAt: 1 }, { expireAfterSeconds: 0 }],
    ["rateLimitBuckets", { keyHash: 1 }, { unique: true }],
    ["rateLimitBuckets", { expiresAt: 1 }, { expireAfterSeconds: 0 }],
    ["releases", { version: 1 }, { unique: true }],
    ["migrations", { migrationId: 1 }, { unique: true }],
  ];

  for (const [col, keys, opts] of specs) {
    await db.collection(col).createIndex(keys, opts);
  }

  console.log(`Initialized ${specs.length} indexes on database "${dbName}".`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Index initialization failed:", err.message);
  process.exit(1);
});
