export const APP_VERSION = "1.0.0";
export const APP_NAME = "Newgen LMS";
export const APP_BUILD_REF =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
  process.env.BUILD_REF ||
  "local-v1.0.0";

export const APP_CHANGELOG = [
  {
    version: "1.0.0",
    date: "2026-12-25",
    summary:
      "Initial release with multi-organization support, flat center hierarchy, strict per-teacher data isolation, attendance, assessments, marks publication, student progress analytics, notices, audit trail, and release notes.",
  },
] as const;
