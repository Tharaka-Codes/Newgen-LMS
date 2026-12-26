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
const dbName = process.env.MONGODB_DB || "newgen_lms";
const adminLogin = (process.env.BOOTSTRAP_ADMIN_LOGIN || "superadmin").trim().toLowerCase();
const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD || process.env.SEED_DEFAULT_PASSWORD;

if (!uri || !adminPassword) {
  console.error("Set MONGODB_URI and BOOTSTRAP_ADMIN_PASSWORD (or SEED_DEFAULT_PASSWORD) in environment.");
  process.exit(1);
}

async function run() {
  await mongoose.connect(uri, { dbName });
  const db = mongoose.connection.db;
  if (!db) throw new Error("No DB handle");

  const existing = await db.collection("users").findOne({ platformRole: "super_admin" });
  if (existing) {
    console.log("Bootstrap refused: a super_admin account already exists.");
    await mongoose.disconnect();
    return;
  }

  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await db.collection("users").insertOne({
    login: adminLogin,
    displayName: "Platform Super Admin",
    passwordHash,
    platformRole: "super_admin",
    status: "active",
    mustChangePassword: false,
    authVersion: 1,
    failedLoginAttempts: 0,
    preferences: { largeText: false, compactMode: false, seasonalAnimation: false },
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  await db.collection("releases").updateOne(
    { version: "1.2.0" },
    {
      $setOnInsert: {
        version: "1.2.0",
        buildRef: "local-v1.2.0",
        notes: "Newgen LMS v1.2.0 with staff assignments and locked results.",
        state: "published",
        publishedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );

  console.log(`Bootstrapped super_admin "${adminLogin}" and release v1.2.0 on "${dbName}".`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Bootstrap failed:", err.message);
  process.exit(1);
});
