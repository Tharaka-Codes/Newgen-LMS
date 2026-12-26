import { getAppOrigin, isProduction } from "./env";
import { forbidden } from "./errors";

export function assertTrustedOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }

  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const allowedOrigin = getAppOrigin();
  const host = request.headers.get("host");

  const checkOrigin = (candidate: string | null): boolean => {
    if (!candidate) return false;
    try {
      const parsed = new URL(candidate).origin;
      if (parsed === allowedOrigin) return true;
      if (host && !isProduction()) {
        const httpMatch = parsed === `http://${host}`;
        const httpsMatch = parsed === `https://${host}`;
        if (httpMatch || httpsMatch) return true;
      }
      if (!isProduction() && (parsed.startsWith("http://localhost:") || parsed.startsWith("http://127.0.0.1:"))) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  if (origin) {
    if (!checkOrigin(origin)) {
      throw forbidden("Invalid request origin.");
    }
    return;
  }

  if (referer) {
    if (!checkOrigin(referer)) {
      throw forbidden("Invalid request referer.");
    }
    return;
  }

  // Non-browser API tests or CLI requests without Origin/Referer are allowed in non-production
  // when Sec-Fetch-Site is absent.
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (isProduction() && secFetchSite !== "same-origin") throw forbidden("Missing trusted origin.");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    throw forbidden("Cross-site request rejected.");
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
