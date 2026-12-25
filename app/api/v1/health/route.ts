import { connectDB } from "@/core/db";
import { APP_BUILD_REF, APP_VERSION } from "@/core/version";
import { jsonOk } from "@/core/http";

export async function GET() {
  let db = "disconnected";
  try {
    const conn = await connectDB();
    db = conn.connection.readyState === 1 ? "connected" : "connecting";
  } catch {
    db = "unavailable";
  }
  return jsonOk({ status: "ok", version: APP_VERSION, buildRef: APP_BUILD_REF, db });
}
