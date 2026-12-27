import { z } from "zod";

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid identifier.");

export const loginInputSchema = z.object({
  login: z.string().trim().min(2, "Enter your login ID or email").max(120),
  password: z.string().min(1, "Enter your password").max(128),
});

export const activateInputSchema = z
  .object({
    login: z.string().trim().min(2, "Enter your login ID").max(120),
    setupCode: z.string().trim().min(6, "Enter the setup code").max(40),
    password: z.string().min(8, "Use at least 8 characters").max(72, "Password is too long"),
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const changePasswordInputSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(8, "Use at least 8 characters").max(72, "Password is too long"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const profileUpdateInputSchema = z.object({
  displayName: z.string().trim().min(2, "Enter your name").max(120),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
});

export const preferencesInputSchema = z.object({
  largeText: z.boolean().optional(),
  compactMode: z.boolean().optional(),
  seasonalAnimation: z.boolean().optional(),
});

export const switchContextSchema = z.object({
  organizationId: objectIdSchema,
  centerId: objectIdSchema,
}).strict();

export const createOrganizationSchema = z.object({
  organizationName: z.string().trim().min(2, "Enter organization name").max(140),
  mainCenterName: z.string().trim().min(2, "Enter main center name").max(140),
  timezone: z.string().trim().min(2).max(64).default("Asia/Colombo"),
  ownerName: z.string().trim().min(2, "Enter owner name").max(120),
  ownerLogin: z.string().trim().min(3, "Enter owner login").max(80),
  ownerEmail: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  ownerPhone: z.string().trim().max(30).optional().or(z.literal("")),
});

export const createCenterSchema = z.object({
  name: z.string().trim().min(2, "Enter center name").max(140),
  timezone: z.string().trim().min(2).max(64).default("Asia/Colombo"),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
});

export const subjectInputSchema = z.object({
  name: z.string().trim().min(2, "Enter subject name").max(100),
  code: z.string().trim().min(2, "Enter subject code").max(24),
  grades: z.array(z.coerce.number().int().min(1).max(13)).min(1, "Choose at least one grade"),
  description: z.string().trim().max(400).optional().or(z.literal("")),
});

export const scheduleSlotSchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:mm format"),
    endTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:mm format"),
  })
  .refine((s) => s.endTime > s.startTime, {
    message: "End time must be later",
    path: ["endTime"],
  });

export const classInputSchema = z.object({
  enrollGrade: z.boolean().optional(),
  subjectId: objectIdSchema,
  title: z.string().trim().min(2, "Enter class name").max(120),
  grade: z.coerce.number().int().min(1, "Choose a grade").max(13),
  term: z.string().trim().min(1).max(60).default("2026 Term 1"),
  room: z.string().trim().max(60).optional().or(z.literal("")),
  rankingsEnabled: z.boolean().default(false),
  schedule: z.array(scheduleSlotSchema).default([]),
});

export const studentInputSchema = z.object({
  classId: objectIdSchema.optional(),
  displayName: z.string().trim().min(2, "Enter student name").max(120),
  admissionNumber: z.string().trim().min(2, "Enter admission number").max(40),
  grade: z.coerce.number().int().min(1, "Choose a grade").max(13),
  login: z.string().trim().min(3, "Enter login ID").max(80).optional().or(z.literal("")),
  guardianName: z.string().trim().max(120).optional().or(z.literal("")),
  guardianPhone: z.string().trim().max(30).optional().or(z.literal("")),
});

export const assessmentInputSchema = z.object({
  classId: objectIdSchema,
  title: z.string().trim().min(2, "Enter test title").max(140),
  type: z.enum(["quiz", "test", "exam", "paper", "assignment"]).default("test"),
  localDate: z.iso.date("Choose a valid date"),
  localTime: z.iso.time({ precision: -1, message: "Choose a start time" }),
  maxMarks: z.coerce.number().min(1, "Enter a positive maximum").max(1000),
});

export const attendanceSaveSchema = z.object({
  targetType: z.enum(["class", "assessment_session"]),
  targetId: objectIdSchema,
  localDate: z.iso.date(),
  occurrenceKey: z.string().trim().min(1).max(64).default("main"),
  state: z.enum(["draft", "finalized"]).default("draft"),
  expectedRevision: z.coerce.number().int().min(0).optional(),
  correctionReason: z.string().trim().max(400).optional(),
  entries: z
    .array(
      z.object({
        studentId: objectIdSchema,
        status: z.enum(["present", "late", "absent", "excused", "unmarked"]),
        note: z.string().trim().max(200).optional(),
      })
    )
    .min(1, "At least one student entry is required"),
});

export const marksSaveSchema = z.object({
  assessmentId: objectIdSchema,
  assessmentSessionId: objectIdSchema.optional(),
  expectedRevision: z.coerce.number().int().min(0).optional(),
  correctionReason: z.string().trim().max(400).optional(),
  entries: z.array(
    z.object({
      studentId: objectIdSchema,
      resultState: z.enum(["unmarked", "scored", "absent", "excused"]),
      score: z.number().min(0).max(1000).nullable(),
      remarks: z.string().trim().max(300).optional(),
    })
  ),
});

export const announcementInputSchema = z.object({
  scope: z.enum(["platform", "organization", "center", "class"]),
  classId: objectIdSchema.optional(),
  title: z.string().trim().min(2, "Enter a title").max(140),
  body: z.string().trim().min(2, "Enter a message").max(4000),
  audience: z.array(z.string()).default(["all"]),
});

export const releaseInputSchema = z.object({
  version: z.string().trim().regex(/^\d+\.\d+\.\d+$/, "Use semantic version e.g. 1.0.1"),
  buildRef: z.string().trim().max(60).default("local"),
  notes: z.string().trim().min(2, "Enter release notes").max(4000),
  state: z.enum(["draft", "published"]).default("draft"),
});

export const personCreateSchema = z.object({
  subjectIds: z.array(objectIdSchema).optional(),
  displayName: z.string().trim().min(2, "Enter full name").max(120),
  login: z.string().trim().min(3, "Enter login ID").max(80),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  role: z.enum(["branch_admin", "teacher", "staff"]),
  centerIds: z.array(objectIdSchema).min(1, "Select at least one center"),
});

export const delegationSchema = z.object({
  targetType: z.enum(["class", "assessment"]),
  targetId: objectIdSchema,
  userId: objectIdSchema,
  attendance: z.boolean(),
  marks: z.boolean(),
}).strict().refine(value => value.targetType === "assessment" || !value.marks, {
  message: "Assign marks on a test.", path: ["marks"],
});

export const studySchema = z.object({
  course: z.string().trim().min(1, "Enter a course").max(100),
  day: z.iso.date("Choose a valid date"),
  minutes: z.number().int().min(1, "Enter at least one minute").max(1440),
  note: z.string().trim().max(240),
}).strict();

export const studyGoalSchema = z.object({
  hours: z.number().int().min(0).max(24),
  minutes: z.number().int().min(0).max(59),
}).strict().refine(({ hours, minutes }) => {
  const total = hours * 60 + minutes;
  return total >= 1 && total <= 1440;
}, { message: "Choose between 1 minute and 24 hours.", path: ["minutes"] });
