import mongoose from "mongoose";

const ALLOWLIST = new Set(["newgen_lms_dev", "newgen_lms_test", "newgen_lms_local"]);
const targetDb = process.env.MONGODB_DB || "";
const confirm = process.env.CONFIRM_RESET_DB || "";
const uri = process.env.MONGODB_URI || "";

if (!ALLOWLIST.has(targetDb) || confirm !== targetDb) {
  console.error(
    `Refusing to reset database. MONGODB_DB must be in [${Array.from(ALLOWLIST).join(", ")}] and CONFIRM_RESET_DB must match exactly.`
  );
  process.exit(1);
}

if (!uri.includes("127.0.0.1") && !uri.includes("localhost")) {
  console.error("Refusing to reset non-local MongoDB URI.");
  process.exit(1);
}

async function run() {
  await mongoose.connect(uri, { dbName: targetDb });
  await mongoose.connection.dropDatabase();
  console.log(`Dropped disposable local database "${targetDb}".`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Reset failed:", err.message);
  process.exit(1);
});
