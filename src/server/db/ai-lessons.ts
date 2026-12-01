import { and, desc, eq } from "drizzle-orm";
import { generateLessonNoteFromScheme } from "@/server/ai/gateway";
import { getAppDb, getMigrationConnection } from "./client";
import { withTenant } from "./rls";
import { curriculumSchemes, lessonNoteEditSignals, lessonNotes } from "./schema";

export async function seedJss1PilotSchemes(): Promise<void> {
  const { db } = getMigrationConnection();

  const schemes = [
    {
      classLevel: "JSS 1",
      subject: "Basic Science",
      termName: "First Term" as const,
      weekNumber: 1,
      topic: "Living and Non-Living Things",
      objectives: [
        "Define living and non-living things",
        "List characteristics of living things (MR NIGER D)",
        "Classify examples from the Nigerian environment",
      ],
      examAlignment: "BECE" as const,
      isConfirmed: true,
    },
    {
      classLevel: "JSS 1",
      subject: "Mathematics",
      termName: "First Term" as const,
      weekNumber: 1,
      topic: "Whole Numbers: Counting, Place Value, and Ordering",
      objectives: [
        "Identify place value of digits up to millions",
        "Write numbers in words and figures",
        "Compare and order whole numbers",
      ],
      examAlignment: "BECE" as const,
      isConfirmed: true,
    },
  ];

  for (const s of schemes) {
    await db
      .insert(curriculumSchemes)
      .values(s)
      .onConflictDoUpdate({
        target: [
          curriculumSchemes.classLevel,
          curriculumSchemes.subject,
          curriculumSchemes.termName,
          curriculumSchemes.weekNumber,
        ],
        set: {
          topic: s.topic,
          objectives: s.objectives,
          isConfirmed: s.isConfirmed,
        },
      });
  }
}

export async function listConfirmedSchemes(classLevel?: string) {
  const db = getAppDb();
  const condition = classLevel
    ? and(eq(curriculumSchemes.isConfirmed, true), eq(curriculumSchemes.classLevel, classLevel))
    : eq(curriculumSchemes.isConfirmed, true);

  return db.select().from(curriculumSchemes).where(condition);
}

export async function generateAndSaveLessonNote(
  tenantId: string,
  input: { schemeId: string; authorUserId: string; teacherGuidance?: string },
) {
  const db = getAppDb();
  const [scheme] = await db
    .select()
    .from(curriculumSchemes)
    .where(and(eq(curriculumSchemes.id, input.schemeId), eq(curriculumSchemes.isConfirmed, true)))
    .limit(1);

  if (!scheme) {
    throw new Error("Confirmed curriculum scheme not found.");
  }

  const content = await generateLessonNoteFromScheme({
    classLevel: scheme.classLevel,
    subject: scheme.subject,
    termName: scheme.termName,
    weekNumber: scheme.weekNumber,
    topic: scheme.topic,
    objectives: scheme.objectives,
    examAlignment: scheme.examAlignment,
    teacherGuidance: input.teacherGuidance,
  });

  return withTenant(tenantId, async (tx) => {
    const [note] = await tx
      .insert(lessonNotes)
      .values({
        tenantId,
        schemeId: scheme.id,
        authorUserId: input.authorUserId,
        title: `${scheme.subject} — ${scheme.topic}`,
        generatedContent: content,
        editedContent: content,
        status: "draft",
      })
      .returning();

    return note;
  });
}

export async function editAndSubmitLessonNote(
  tenantId: string,
  input: {
    lessonNoteId: string;
    teacherUserId: string;
    editedContent: string;
    submit: boolean;
  },
) {
  return withTenant(tenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(lessonNotes)
      .where(and(eq(lessonNotes.tenantId, tenantId), eq(lessonNotes.id, input.lessonNoteId)))
      .limit(1);

    if (!existing) {
      throw new Error("Lesson note not found.");
    }

    const [updated] = await tx
      .update(lessonNotes)
      .set({
        editedContent: input.editedContent,
        status: input.submit ? "submitted" : existing.status,
        updatedAt: new Date(),
      })
      .where(and(eq(lessonNotes.tenantId, tenantId), eq(lessonNotes.id, existing.id)))
      .returning();

    const lengthDelta = input.editedContent.length - existing.generatedContent.length;
    const wasModified = input.editedContent.trim() !== existing.generatedContent.trim();

    if (wasModified) {
      await tx.insert(lessonNoteEditSignals).values({
        tenantId,
        lessonNoteId: existing.id,
        schemeId: existing.schemeId,
        teacherUserId: input.teacherUserId,
        editSummary: { lengthDelta, submitted: input.submit },
      });
    }

    return updated;
  });
}

export async function reviewLessonNote(
  tenantId: string,
  input: {
    lessonNoteId: string;
    reviewerUserId: string;
    decision: "approved" | "revision_requested";
    comment?: string | null;
  },
) {
  return withTenant(tenantId, async (tx) => {
    const [updated] = await tx
      .update(lessonNotes)
      .set({
        status: input.decision,
        reviewerUserId: input.reviewerUserId,
        reviewComment: input.comment ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(lessonNotes.tenantId, tenantId), eq(lessonNotes.id, input.lessonNoteId)))
      .returning();

    return updated ?? null;
  });
}

export async function listLessonNotes(tenantId: string) {
  return withTenant(tenantId, async (tx) => {
    return tx.select().from(lessonNotes).orderBy(desc(lessonNotes.updatedAt)).limit(50);
  });
}
