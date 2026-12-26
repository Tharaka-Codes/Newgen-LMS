# Newgen LMS v1.1.0 — Access Matrix & Threat Model

## Role Access Matrix

| Resource / Action | Super Admin | Owner | Branch Admin | Teacher | Staff (with grant) | Student |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| Provision Organization + Main Center + Owner | Allow | Deny | Deny | Deny | Deny | Deny |
| Manage sub-centers | View | Own organization | View assigned only | Deny | Deny | Deny |
| Manage staff accounts | Deny | Own organization | View assigned only | Deny | Deny | Deny |
| System Settings & Release Notes | Allow | Read version | Read version | Read version | Read version | Read version |
| Audit Trail | Platform all | Org-scoped | Assigned center | Own actions only (limited) | Deny | Deny |
| Subject Catalog (read name/code/grades) | Deny | Allow (org) | Allow (center) | Allow (center) | Assigned | Enrolled only |
| Subject Create / Edit | Deny | Allow | Allow (center) | Create; edit own unused | Deny | Deny |
| Classes | Deny | Read only | Read only | Own only | Assigned only | Enrolled only |
| Edit enrollments | Deny | Deny | Deny | Own classes only | Deny | Deny |
| Students Profile (global identity) | Deny | Org-managed | Assigned center | Create/manage enrolled; exact admission lookup | Granted only | Own profile read |
| Attendance | Deny | Read only | Read only | Own classes and tests | Exact attendance grant | Own finalized only |
| Assessments & Sittings | Deny | Oversight only | Oversight only | **Own classes only** | Granted assessment only | Enrolled published/scheduled |
| Save draft marks after start | Deny | Deny | Deny | Own only | Exact marks grant | Deny |
| Publish marks once | Deny | Deny | Deny | Own only | Deny | Deny |
| Results | Deny | Current center | Current center | Own only | Assigned marks only | Own published only |
| Class Rankings | Deny | Oversight | Oversight | Own class (optional) | Deny | Own position only (if enabled) |
| Org / Center Announcements | Platform notice | Allow (org/center) | Allow (assigned center) | Deny | Deny | Read targeted |
| Class Announcements | Deny | Oversight | Oversight | **Own classes only** | Deny | Read enrolled |
| Own Profile / Password / Devices | Allow | Allow | Allow | Allow | Allow | Allow |

## Conflict & Precedence Rules
1. Explicit denial wins over allow.
2. Teacher isolation (`teacherOwnerId === actor.userId`) is mandatory in Teacher mode and cannot be bypassed via additive staff grants.
3. Conflicting teacher and privileged oversight roles for the same scope are prohibited.
4. No self-grant of roles, center assignments, or permissions.
5. Inaccessible and nonexistent resource IDs both return HTTP `404` to prevent resource enumeration.

## Threat Model Summary
| Threat | Control |
| --- | --- |
| Cross-tenant data leak | Mandatory `organizationId` and `centerId` on all tenant schemas; derived strictly from verified session & active context. |
| Cross-teacher data leak (same center) | Mandatory `teacherOwnerId` derived server-side on every academic record; enforced before counts/pagination/joins/exports. |
| Account takeover / credential stuffing | bcryptjs (cost >= 10, explicit 72-byte UTF-8 check), opaque 32-byte random session tokens stored as SHA-256 digests, idle + absolute expiry, Mongo-backed rate limits (IP + account), lockout after max attempts, `authVersion` invalidation on password change/block. |
| CSRF / forged mutation | Trusted `Origin` / `Referer` check on cookie-authenticated mutations, `SameSite=Lax`, `HttpOnly`, `Secure` (prod) cookies, no mutations on GET. |
| Accidental publication / partial write | Explicit `scheduled -> draft -> ready -> published` state machine, mandatory resolution of unmarked/missing entries before finalization/publication, atomic optimistic concurrency (`revision`), transaction guards where supported. |
| Lost / shared device | Device session list, single-device revoke, sign-out-others, idle timeout. |
| CSV formula injection | Leading `=`, `+`, `-`, `@`, tab, CR characters prefixed safely on export. |
| Sensitive log exposure | Redacted audit metadata; never log passwords, tokens, raw cookies, or stack traces. |
