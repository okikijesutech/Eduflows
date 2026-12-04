import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export type TenantTier = "free" | "pro" | "enterprise";
export type TenantStatus = "active" | "suspended";
export interface EnabledModulesOverride {
  smsAlerts?: boolean;
  resultsWrite?: boolean;
  feesWrite?: boolean;
  aiLessons?: boolean;
}
export type MembershipRole = "admin" | "teacher" | "student" | "parent";
export type PilotApplicationStatus = "pending" | "approved" | "rejected" | "provisioned";
export type MembershipStatus = "active" | "suspended";
export type TermName = "First Term" | "Second Term" | "Third Term";
export type StudentGender = "M" | "F";
export type StudentStatus = "active" | "graduated" | "withdrawn";
export type GuardianRelationship = "mother" | "father" | "guardian";
export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export type AnnouncementAudience = "all" | "staff" | "parents";
export type OutboxEventType = "attendance.absent_alert" | "announcement.broadcast";
export type OutboxStatus = "pending" | "dispatched" | "failed";
export type GradingScale = "waec" | "af";
export type InvoiceStatus = "unpaid" | "partial" | "paid";
export type PaymentChannel = "paystack" | "monnify" | "bank_transfer" | "cash";
export type ApplicationStatus = "pending" | "shortlisted" | "admitted" | "rejected" | "enrolled";
export type ExamAlignment = "WAEC" | "NECO" | "JAMB" | "BECE" | "NERDC";
export type LessonNoteStatus = "draft" | "submitted" | "approved" | "revision_requested";

export const tenants = pgTable("tenants", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  tier: text("tier").$type<TenantTier>().notNull().default("free"),
  status: text("status").$type<TenantStatus>().notNull().default("active"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  graceEndsAt: timestamp("grace_ends_at", { withTimezone: true }),
  studentQuotaOverride: integer("student_quota_override"),
  enabledModules: jsonb("enabled_modules").$type<EnabledModulesOverride>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Global identity tables managed by Better Auth.
 * Identity is separate from school membership so one user can belong to multiple schools.
 */
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  phoneNumber: text("phone_number").unique(),
  phoneNumberVerified: boolean("phone_number_verified").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Tenant-scoped school memberships (RLS enforced).
 */
export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").$type<MembershipRole>().notNull(),
    status: text("status").$type<MembershipStatus>().notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("memberships_tenant_user_idx").on(table.tenantId, table.userId)],
);

/**
 * Fail-closed Postgres rate-limit buckets (e.g. OTP send throttling).
 */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

/**
 * Minimal Phase 0 table used solely to verify Postgres RLS isolation.
 */
export const rlsSmokeRecords = pgTable("rls_smoke_records", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Phase 2: Roster tables (all tenant-scoped with forced Postgres RLS).
 */
export const academicSessions = pgTable(
  "academic_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isActive: boolean("is_active").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("academic_sessions_tenant_name_idx").on(table.tenantId, table.name)],
);

export const terms = pgTable(
  "terms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => academicSessions.id, { onDelete: "cascade" }),
    name: text("name").$type<TermName>().notNull(),
    startsOn: date("starts_on"),
    endsOn: date("ends_on"),
    isActive: boolean("is_active").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("terms_tenant_session_name_idx").on(table.tenantId, table.sessionId, table.name),
  ],
);

export const classes = pgTable(
  "classes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("classes_tenant_name_idx").on(table.tenantId, table.name)],
);

export const classArms = pgTable(
  "class_arms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("class_arms_tenant_class_name_idx").on(table.tenantId, table.classId, table.name),
  ],
);

export const subjects = pgTable(
  "subjects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("subjects_tenant_code_idx").on(table.tenantId, table.code)],
);

export const staffProfiles = pgTable(
  "staff_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    staffNo: text("staff_no").notNull(),
    fullName: text("full_name").notNull(),
    phoneNumber: text("phone_number").notNull(),
    roleTitle: text("role_title").notNull().default("Teacher"),
    status: text("status").$type<"active" | "inactive">().notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("staff_profiles_tenant_staff_no_idx").on(table.tenantId, table.staffNo)],
);

export const subjectAssignments = pgTable(
  "subject_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    classArmId: uuid("class_arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staffProfiles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("subject_assignments_tenant_arm_subject_idx").on(
      table.tenantId,
      table.classArmId,
      table.subjectId,
    ),
  ],
);

export const students = pgTable(
  "students",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    admissionNo: text("admission_no").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    gender: text("gender").$type<StudentGender>(),
    dateOfBirth: date("date_of_birth"),
    classArmId: uuid("class_arm_id").references(() => classArms.id, { onDelete: "set null" }),
    status: text("status").$type<StudentStatus>().notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("students_tenant_admission_idx").on(table.tenantId, table.admissionNo)],
);

export const guardianLinks = pgTable(
  "guardian_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    guardianUserId: text("guardian_user_id").references(() => user.id, { onDelete: "set null" }),
    guardianName: text("guardian_name").notNull(),
    guardianPhone: text("guardian_phone").notNull(),
    relationship: text("relationship").$type<GuardianRelationship>().notNull().default("guardian"),
    isPrimary: boolean("is_primary").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("guardian_links_tenant_student_phone_idx").on(
      table.tenantId,
      table.studentId,
      table.guardianPhone,
    ),
  ],
);

/**
 * Phase 3: Daily Ops tables (all tenant-scoped with forced Postgres RLS).
 */
export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    termId: uuid("term_id").references(() => terms.id, { onDelete: "set null" }),
    classArmId: uuid("class_arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    attendanceDate: date("attendance_date").notNull(),
    status: text("status").$type<AttendanceStatus>().notNull(),
    markedBy: text("marked_by").references(() => user.id, { onDelete: "set null" }),
    clientMutationId: text("client_mutation_id").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("attendance_records_tenant_student_date_idx").on(
      table.tenantId,
      table.studentId,
      table.attendanceDate,
    ),
  ],
);

export const announcements = pgTable("announcements", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  audience: text("audience").$type<AnnouncementAudience>().notNull().default("all"),
  publishedBy: text("published_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    eventType: text("event_type").$type<OutboxEventType>().notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").$type<OutboxStatus>().notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("outbox_events_tenant_idempotency_idx").on(table.tenantId, table.idempotencyKey),
  ],
);

/**
 * Phase 4: Results & school branding tables (all tenant-scoped with forced Postgres RLS).
 */
export const schoolBranding = pgTable("school_branding", {
  tenantId: uuid("tenant_id")
    .primaryKey()
    .references(() => tenants.id, { onDelete: "cascade" }),
  motto: text("motto"),
  address: text("address"),
  logoDataUrl: text("logo_data_url"),
  stampDataUrl: text("stamp_data_url"),
  gradingScale: text("grading_scale").$type<GradingScale>().notNull().default("waec"),
  caMaxScore: integer("ca_max_score").notNull().default(40),
  examMaxScore: integer("exam_max_score").notNull().default(60),
  admissionNoPrefix: text("admission_no_prefix").notNull().default("ADM"),
  admissionNoFormat: text("admission_no_format").notNull().default("{PREFIX}/{YYYY}/{SEQ:4}"),
  admissionNextSeq: integer("admission_next_seq").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const subjectScores = pgTable(
  "subject_scores",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    classArmId: uuid("class_arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    caScore: integer("ca_score").notNull().default(0),
    examScore: integer("exam_score").notNull().default(0),
    totalScore: integer("total_score").notNull().default(0),
    grade: text("grade").notNull(),
    remark: text("remark").notNull(),
    enteredBy: text("entered_by").references(() => user.id, { onDelete: "set null" }),
    clientMutationId: text("client_mutation_id").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("subject_scores_tenant_term_subject_student_idx").on(
      table.tenantId,
      table.termId,
      table.subjectId,
      table.studentId,
    ),
  ],
);

export const termResultPublications = pgTable(
  "term_result_publications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    classArmId: uuid("class_arm_id")
      .notNull()
      .references(() => classArms.id, { onDelete: "cascade" }),
    publishedBy: text("published_by").references(() => user.id, { onDelete: "set null" }),
    publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("term_result_publications_tenant_term_arm_idx").on(
      table.tenantId,
      table.termId,
      table.classArmId,
    ),
  ],
);

/**
 * Phase 5: Fees & immutable audit logs (all tenant-scoped with forced Postgres RLS).
 */
export const feeStructures = pgTable("fee_structures", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  termId: uuid("term_id")
    .notNull()
    .references(() => terms.id, { onDelete: "cascade" }),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  amountKobo: integer("amount_kobo").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const studentInvoices = pgTable(
  "student_invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    totalKobo: integer("total_kobo").notNull(),
    paidKobo: integer("paid_kobo").notNull().default(0),
    status: text("status").$type<InvoiceStatus>().notNull().default("unpaid"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("student_invoices_tenant_term_student_idx").on(
      table.tenantId,
      table.termId,
      table.studentId,
    ),
  ],
);

export const feePayments = pgTable(
  "fee_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => studentInvoices.id, { onDelete: "cascade" }),
    amountKobo: integer("amount_kobo").notNull(),
    channel: text("channel").$type<PaymentChannel>().notNull(),
    providerRef: text("provider_ref"),
    recordedBy: text("recorded_by").references(() => user.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("fee_payments_tenant_provider_ref_idx").on(table.tenantId, table.providerRef),
  ],
);

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id").notNull(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Phase 6: Admissions applications (tenant-scoped with forced Postgres RLS).
 */
export const admissionApplications = pgTable("admission_applications", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  gender: text("gender").$type<StudentGender>(),
  targetClassName: text("target_class_name").notNull(),
  guardianName: text("guardian_name").notNull(),
  guardianPhone: text("guardian_phone").notNull(),
  relationship: text("relationship").$type<GuardianRelationship>().notNull().default("guardian"),
  status: text("status").$type<ApplicationStatus>().notNull().default("pending"),
  convertedStudentId: uuid("converted_student_id").references(() => students.id, {
    onDelete: "set null",
  }),
  reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Phase 7: AI Layer (confirmed global curriculum schemes + RLS-scoped lesson notes).
 */
export const curriculumSchemes = pgTable(
  "curriculum_schemes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classLevel: text("class_level").notNull(),
    subject: text("subject").notNull(),
    termName: text("term_name").$type<TermName>().notNull(),
    weekNumber: integer("week_number").notNull(),
    topic: text("topic").notNull(),
    objectives: jsonb("objectives").$type<string[]>().notNull().default([]),
    examAlignment: text("exam_alignment").$type<ExamAlignment>().notNull().default("BECE"),
    isConfirmed: boolean("is_confirmed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("curriculum_schemes_unique_idx").on(
      table.classLevel,
      table.subject,
      table.termName,
      table.weekNumber,
    ),
  ],
);

export const lessonNotes = pgTable("lesson_notes", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  schemeId: uuid("scheme_id")
    .notNull()
    .references(() => curriculumSchemes.id, { onDelete: "restrict" }),
  authorUserId: text("author_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  generatedContent: text("generated_content").notNull(),
  editedContent: text("edited_content").notNull(),
  status: text("status").$type<LessonNoteStatus>().notNull().default("draft"),
  reviewerUserId: text("reviewer_user_id").references(() => user.id, { onDelete: "set null" }),
  reviewComment: text("review_comment"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const lessonNoteEditSignals = pgTable("lesson_note_edit_signals", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  lessonNoteId: uuid("lesson_note_id")
    .notNull()
    .references(() => lessonNotes.id, { onDelete: "cascade" }),
  schemeId: uuid("scheme_id")
    .notNull()
    .references(() => curriculumSchemes.id, { onDelete: "cascade" }),
  teacherUserId: text("teacher_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  editSummary: jsonb("edit_summary").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Monnify dedicated virtual bank accounts per student (RLS enforced).
 */
export const studentVirtualAccounts = pgTable(
  "student_virtual_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    accountReference: text("account_reference").notNull().unique(),
    accountNumber: text("account_number").notNull(),
    bankName: text("bank_name").notNull(),
    accountName: text("account_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("student_virtual_accounts_tenant_student_idx").on(table.tenantId, table.studentId),
  ],
);

/**
 * Pilot onboarding applications (global intake queue prior to tenant provisioning).
 */
export const pilotApplications = pgTable("pilot_applications", {
  id: uuid("id").defaultRandom().primaryKey(),
  schoolName: text("school_name").notNull(),
  cityState: text("city_state").notNull(),
  desiredSlug: text("desired_slug").notNull(),
  estimatedStudents: integer("estimated_students").notNull(),
  requestedTier: text("requested_tier").$type<TenantTier>().notNull().default("pro"),
  contactName: text("contact_name").notNull(),
  contactPhone: text("contact_phone").notNull(),
  contactEmail: text("contact_email"),
  status: text("status").$type<PilotApplicationStatus>().notNull().default("pending"),
  provisionedTenantId: uuid("provisioned_tenant_id").references(() => tenants.id, {
    onDelete: "set null",
  }),
  reviewNote: text("review_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
