# Newgen LMS v1.0.0 — Architecture Note

## Overview
Newgen LMS is a single modular Next.js 16 (App Router) application backed by MongoDB/Mongoose with strict TypeScript, Tailwind CSS v4, and shadcn/ui primitives. It serves five role experiences from one codebase and one MongoDB connection pool:

- **Super Admin** (`platformRole: "super_admin"`): Platform-level organization onboarding, main center + first owner provisioning, account blocks, system settings, security controls, audit trail, and release notes. No routine access to individual student academic records.
- **Center Owner / Branch Admin** (`organizationRole: "owner"` | `"branch_admin"`): Organization and flat center list management (`mainCenterId` designation, no recursive tree), staff/teacher/student lifecycle, center assignments, delegated staff grants, reports, and center-wide notices.
- **Teacher** (`centerAssignment.role: "teacher"`): Strict per-teacher academic isolation (`teacherOwnerId`). Manages own classes, subjects (shared catalog definition), enrollments, attendance sessions, assessments, marks, publication, class notices, and single-teacher student reports.
- **Staff** (`centerAssignment.role: "staff"`): Zero implicit authority. Sees and mutates only explicitly delegated `staffGrants` (center, class, or assessment + exact allowed actions).
- **Student** (`organizationRole: "student"` + `studentProfiles`): Sees only own enrolled classes, schedule, published marks, progress, attendance, notices, and profile. Optional per-class ranking shows only the student's own position.

## Directory Structure
- `app/`: Route groups `(auth)` and `(app)`, layouts, loading/error boundaries, thin Server Component pages, and `app/api/v1/**` route handlers.
- `core/`: Database connection (`db.ts`), validated environment (`env.ts`), password hashing (`password.ts`), opaque session management (`session.ts`), CSRF/origin guard (`csrf.ts`), Mongo-backed rate limiting (`rate-limit.ts`), structured errors (`errors.ts`), request context & authorization guards (`auth.ts`, `permissions.ts`), audit logger (`audit.ts`), and version source (`version.ts`).
- `modules/`: Domain modules containing Mongoose models, Zod schemas (browser-safe inputs + strict server commands), scoped queries, and mutation services:
  - `organizations/` — organizations, centers, settings
  - `users/` — users, memberships, centerAssignments, studentProfiles, staffGrants, setupTokens
  - `learning/` — subjects, classes, enrollments
  - `attendance/` — attendanceSessions, attendanceEntries
  - `assessments/` — assessments, assessmentSessions, marks
  - `reporting/` — deterministic grade/percentage/attendance calculations, analysis, CSV export with formula protection
  - `notices/` — announcements (organization/center public vs. teacher class-scoped)
  - `releases/` — releases, changelog metadata, migrations
- `components/ui/`: Configured shadcn primitives (only audited overrides to match globals.css tokens).
- `components/shared/`: Reusable product controls (`ActionButton`, `CardActions`, `DataCard`, `DataTable`, `ResponsiveCollection`, `FormSheet`, `DatePicker`, `ConfirmAction`, `EmptyState`, `ErrorState`, `LoadingState`, `PageHeader`, `ProfileCard`, `StatusText`, `Pagination`, `ListToolbar`, `ViewSwitch`).
- `components/layout/`: `WorkspaceShell`, `AppSidebar` (desktop grouped sidebar), `MobileNav` (bottom tabs + More sheet), `AppHeader`, `CenterSwitcher`, `PageFooter`, `VersionLabel`, `IdleTimeout`, `Providers`.
- `components/{admin,teacher,staff,student,students,charts,leaderboard}/`: Role-composed views built on shared components.
- `lib/`: Small pure utilities (`cn`, date/timezone formatting, grade range collapsing, CSV escaping).

## Request Path
1. **Validate Input**: Parse route params, query strings, and JSON body with strict Zod schemas (`.strict()` rejects unknown fields).
2. **Rate Limit**: Apply Mongo-backed atomic rate limits (IP + account/session/tenant buckets) returning HTTP 429 + `Retry-After` when exceeded.
3. **Establish Session & Active Scope**: Verify opaque session cookie digest against `sessions`, check `idleExpiresAt`/`expiresAt`/`revokedAt`, verify active user status and `authVersion`, resolve active `organizationId` and `centerId`.
4. **Authorize Action & Resource**: Check platform role, organization membership, active center assignment, explicit `staffGrants`, and **strict `teacherOwnerId === actor.userId` predicate** before any read, count, sort, projection, or mutation. Return uniform `404` for inaccessible and nonexistent resource IDs.
5. **Perform Scoped Operation**: Execute Mongoose query/mutation with atomic updates, optimistic concurrency (`revision`), and transactions where supported by replica set topology.
6. **Audit**: Write redacted `auditEvents` for security, access, attendance, marks, publication, deletions, and release events.
7. **Return Minimal Typed DTO**: Strip internal fields and credentials. Include `requestId`. Never leak stack traces.

## Relationship Diagram
```mermaid
erDiagram
    organizations ||--|{ centers : "has flat list"
    organizations ||--o{ memberships : "enrolls"
    users ||--o{ memberships : "holds"
    memberships ||--o{ centerAssignments : "assigned to"
    centers ||--o{ centerAssignments : "hosts"
    memberships ||--o| studentProfiles : "has profile"
    centerAssignments ||--o{ staffGrants : "delegated via"
    centers ||--o{ subjects : "catalogs"
    centers ||--o{ classes : "offers"
    subjects ||--o{ classes : "categorizes"
    users ||--o{ classes : "owns (teacherOwnerId)"
    classes ||--o{ enrollments : "has"
    studentProfiles ||--o{ enrollments : "joins"
    classes ||--o{ assessments : "contains"
    assessments ||--o{ assessmentSessions : "sittings"
    classes ||--o{ attendanceSessions : "meetings"
    assessmentSessions ||--o{ attendanceSessions : "exam roll"
    attendanceSessions ||--o{ attendanceEntries : "records"
    studentProfiles ||--o{ attendanceEntries : "marked"
    assessmentSessions ||--o{ marks : "scores"
    studentProfiles ||--o{ marks : "earns"
    organizations ||--o{ announcements : "broadcasts"
    organizations ||--o{ auditEvents : "logs"
    users ||--o{ sessions : "authenticates"
    users ||--o{ setupTokens : "activates/resets"
```

## Non-Negotiable Teacher Privacy Boundary
Every teacher-owned document (`classes`, `enrollments`, `assessments`, `assessmentSessions`, `attendanceSessions`, `attendanceEntries`, `marks`, class `announcements`) stores immutable `organizationId`, `centerId`, and `teacherOwnerId`.
- `teacherOwnerId` is derived server-side from the authenticated teacher (or explicitly selected valid center teacher when an Owner/Admin creates a class). It is **never** accepted as a writable field in teacher payloads.
- `createdBy` records the audit actor (e.g., delegated staff) and never replaces `teacherOwnerId`.
- Every teacher query scopes on `{ organizationId, centerId, teacherOwnerId: actor.userId }` **before** pagination, counts, sorting, projection, or aggregation.
- Cross-teacher batches are rejected atomically with no partial writes.
- Students have a single center-managed identity (`studentProfiles._id` as `studentId`), while Teacher A and Teacher B see strictly disjoint histories, scores, percentages, attendance rates, charts, and exports for that shared student.

## Next.js 16 Compatibility Notes
`next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`. Dynamic Server Components that read `cookies()`, `headers()`, `params`, `searchParams`, or query MongoDB are wrapped in `<Suspense>` with deterministic skeletons so Next.js can prerender route shells cleanly.
