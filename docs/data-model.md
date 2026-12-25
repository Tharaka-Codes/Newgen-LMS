# Newgen LMS v1.0.0 — Data Model & Field Dictionary

## Conventions
- All tenant collections require `organizationId` (`ObjectId`). Center-scoped collections require `centerId` (`ObjectId`).
- All teacher-owned academic collections require `teacherOwnerId` (`ObjectId` referencing `users._id`).
- `studentId` throughout the codebase means `studentProfiles._id` (never `users._id`).
- Timestamps (`createdAt`, `updatedAt`) are stored in UTC. Local calendar dates (`localDate`) use `YYYY-MM-DD` computed in the center's IANA timezone (default `Asia/Colombo`).
- Mutable workflow collections include `revision: Number` for optimistic concurrency control.

## Collections
1. **users**: `login` (normalized lowercase unique), `displayName`, `email` (optional), `phone` (optional), `passwordHash` (`select: false`), `platformRole` (`"none" | "super_admin"`), `status` (`"invited" | "active" | "blocked"`), `mustChangePassword`, `authVersion`, `passwordChangedAt`, `failedLoginAttempts`, `lockedUntil`, `lastLoginAt`, `preferences` (`{ largeText, compactMode }`).
2. **organizations**: `name`, `slug` (unique), `status` (`"active" | "suspended"`), `mainCenterId`, `createdBy`.
3. **centers**: `organizationId`, `name`, `slug`, `isMain`, `timezone` (default `"Asia/Colombo"`), `address`, `phone`, `status` (`"active" | "archived"`). Unique `{ organizationId, slug }`.
4. **memberships**: `organizationId`, `userId`, `organizationRole` (`"owner" | "branch_admin" | "teacher" | "staff" | "student"`), `status` (`"invited" | "active" | "suspended" | "left"`). Unique `{ organizationId, userId }`.
5. **centerAssignments**: `organizationId`, `centerId`, `membershipId`, `userId`, `role` (`"owner" | "branch_admin" | "teacher" | "staff" | "student"`), `status` (`"active" | "revoked"`), `permissionOverrides` (`{ allow: string[], deny: string[] }`). Unique `{ centerId, membershipId, role }`.
6. **studentProfiles**: `organizationId`, `membershipId`, `userId`, `admissionNumber`, `normalizedAdmissionNumber`, `grade`, `guardianName`, `guardianPhone`, `dateOfBirth`, `status` (`"active" | "archived"`). Unique `{ organizationId, membershipId }`, partial unique `{ organizationId, normalizedAdmissionNumber }`.
7. **staffGrants**: `organizationId`, `centerId`, `membershipId`, `userId`, `targetType` (`"center" | "class" | "assessment"`), `targetId`, `actions` (`string[]`), `expiresAt`, `revokedAt`, `grantedBy`.
8. **subjects**: `organizationId`, `centerId`, `name`, `code`, `normalizedCode`, `grades` (`number[]`), `description`, `status` (`"active" | "archived"`), `createdBy`, `ownerTeacherId` (optional creator reference for edit-unused rule). Unique `{ centerId, normalizedCode }`.
9. **classes**: `organizationId`, `centerId`, `subjectId`, `teacherOwnerId`, `title`, `slug`, `grade`, `term`, `schedule` (`[{ dayOfWeek, startTime, endTime }]`), `specialDates` (`string[]`), `room`, `rankingsEnabled` (default `false`), `status` (`"active" | "archived"`), `createdBy`, `revision`. Unique `{ centerId, slug }`. Index `{ organizationId, centerId, teacherOwnerId, status, _id }`.
10. **enrollments**: `organizationId`, `centerId`, `classId`, `teacherOwnerId`, `studentId`, `joinedAt`, `endedAt`, `teacherNotes`, `status` (`"active" | "ended"`), `createdBy`. Partial unique `{ classId, studentId }` where `status: "active"`.
11. **assessments**: `organizationId`, `centerId`, `classId`, `teacherOwnerId`, `title`, `type` (`"quiz" | "test" | "exam" | "paper" | "assignment"`), `slug`, `scheduledAt`, `maxMarks`, `state` (`"scheduled" | "draft" | "ready" | "published" | "archived"`), `gradingScale` (`[{ label, minPercent, maxPercent }]`), `gradingPolicyVersion`, `publishedAt`, `createdBy`, `revision`. Unique `{ centerId, slug }`.
12. **assessmentSessions**: `organizationId`, `centerId`, `classId`, `assessmentId`, `teacherOwnerId`, `attempt` (`number`, default 1), `label`, `startsAt`, `localDate`, `maxMarks`, `state` (`"scheduled" | "draft" | "ready" | "published"`), `publishedAt`, `rosterStudentIds` (`ObjectId[]`), `revision`. Unique `{ assessmentId, attempt }`.
13. **attendanceSessions**: `organizationId`, `centerId`, `teacherOwnerId`, `targetType` (`"class" | "assessment_session"`), `classId` (optional), `assessmentSessionId` (optional), `occurrenceKey`, `startsAt`, `localDate`, `state` (`"draft" | "finalized"`), `revision`, `finalizedBy`, `finalizedAt`, `correctionReason`. Unique `{ targetType, classId, assessmentSessionId, occurrenceKey }`.
14. **attendanceEntries**: `organizationId`, `centerId`, `teacherOwnerId`, `sessionId`, `studentId`, `status` (`"present" | "late" | "absent" | "excused" | "unmarked"`), `note`, `markedBy`, `markedAt`. Unique `{ sessionId, studentId }`.
15. **marks**: `organizationId`, `centerId`, `teacherOwnerId`, `classId`, `assessmentId`, `assessmentSessionId`, `studentId`, `score` (`number | null`), `resultState` (`"unmarked" | "scored" | "absent" | "excused"`), `maxMarksSnapshot`, `gradeLabelSnapshot`, `remarks`, `enteredBy`, `revision`, `publishedAt`, `correctionReason`. Unique `{ assessmentSessionId, studentId }`.
16. **announcements**: `organizationId`, `centerId` (optional for org-wide), `classId` (optional), `teacherOwnerId` (optional, required for class notices), `scope` (`"platform" | "organization" | "center" | "class"`), `audience` (`string[]`), `title`, `body`, `authorId`, `state` (`"draft" | "published" | "archived"`), `publishedAt`, `expiresAt`, `readByUserIds` (`ObjectId[]`).
17. **settings**: `scope` (`"platform" | "organization" | "center"`), `organizationId`, `centerId`, `key`, `value`, `revision`, `updatedBy`. Unique `{ scope, organizationId, centerId, key }`.
18. **sessions**: `userId`, `tokenDigest` (unique), `activeOrganizationId`, `activeCenterId`, `deviceLabel`, `createdAt`, `lastSeenAt`, `idleExpiresAt`, `expiresAt` (TTL), `revokedAt`, `lastAuthAt`.
19. **setupTokens**: `purpose` (`"activate" | "reset"`), `userId`, `digest` (unique), `expiresAt` (TTL), `usedAt`, `createdBy`.
20. **rateLimitBuckets**: `keyHash` (unique), `windowStart`, `count`, `expiresAt` (TTL).
21. **auditEvents**: `actorUserId`, `actorRole`, `organizationId`, `centerId`, `action`, `resourceType`, `resourceId`, `outcome` (`"success" | "denied" | "error"`), `requestId`, `metadata` (redacted), `createdAt`.
22. **releases**: `version` (unique), `buildRef`, `notes`, `state` (`"draft" | "published"`), `publishedBy`, `publishedAt`.
23. **migrations**: `migrationId` (unique), `checksum`, `appliedAt`.
