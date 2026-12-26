export const APP_VERSION = "1.2.0";
export const APP_NAME = "Newgen LMS";
export const APP_BUILD_REF =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
  process.env.BUILD_REF ||
  `local-v${APP_VERSION}`;

export const APP_CHANGELOG = [
  {
    version: "1.2.0",
    date: "2026-12-26",
    summary: "List search and filters, newest records first, student scores, subject insights and a shared calendar.",
  },
  {
    version: "1.1.0",
    date: "2026-12-26",
    summary: "Scoped dashboards, class details, staff assignments, assessment attendance, scheduled entry and locked results.",
  },
  {
    version: "1.0.0",
    date: "2026-12-25",
    summary:
      "Initial release with multi-organization support, flat center hierarchy, strict per-teacher data isolation, attendance, assessments, marks publication, student progress analytics, notices, audit trail, and release notes.",
  },
] as const;
