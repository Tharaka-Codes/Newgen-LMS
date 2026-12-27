import { createHash } from "node:crypto";
import { connection } from "next/server";
import { createRequestId, unauthorized } from "@/core/errors";
import { jsonError, jsonOk } from "@/core/http";
import { clearSessionCookie, getRawSessionTokenFromCookies, loadActiveSession } from "@/core/session";

export async function GET() {
  await connection();
  const requestId = createRequestId();
  try {
    // Checking the deadline is not activity and must never extend the session.
    const token = await getRawSessionTokenFromCookies();
    const loaded = await loadActiveSession(token, false);
    if (!loaded) {
      const response = jsonError(unauthorized(), requestId);
      if (token) clearSessionCookie(response);
      return response;
    }
    const { session } = loaded;
    const deadline = Math.min(session.idleExpiresAt.getTime(), session.expiresAt.getTime());
    return jsonOk({
      remainingMs: Math.max(0, deadline - Date.now()),
      marker: createHash("sha256").update(session._id.toString()).digest("hex"),
    }, 200, requestId);
  } catch (error) {
    return jsonError(error, requestId);
  }
}
