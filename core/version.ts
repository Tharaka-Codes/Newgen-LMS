export const APP_VERSION = "1.6.0";
export const APP_NAME = "Newgen LMS";
export const APP_BUILD_REF =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
  process.env.BUILD_REF ||
  `local-v${APP_VERSION}`;

export const APP_CHANGELOG = [
  {
    version: "1.6.0",
    date: "2026-12-27",
    summary: "Study goals and trophies on Home, remembered animation settings and session timeout messages.",
  },
  {
    version: "1.5.0",
    date: "2026-12-27",
    summary: "Personal daily study goals and trophies with a history of earned dates.",
  },
  {
    version: "1.4.0",
    date: "2026-12-27",
    summary: "Self studies now tracks daily goals and study streaks with day, week and month views.",
  },
  {
    version: "1.3.0",
    date: "2026-12-27",
    summary: "Teacher subject assignments, grade enrolment, private rosters, attendance-based marks and student self studies.",
  },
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
