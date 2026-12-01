import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  editAndSubmitLessonNote,
  generateAndSaveLessonNote,
  listConfirmedSchemes,
  listLessonNotes,
  reviewLessonNote,
} from "@/server/db/ai-lessons";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import {
  cleanupSmokeRecords,
  countEditSignalsForTenant,
  listLessonNotesWithoutTenantContext,
} from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase 7 AI lesson notes, edit signals, and RLS isolation", () => {
  let schoolA: SeededSchool;
  let schoolB: SeededSchool;
  let demoAdminUserId: string;

  beforeAll(async () => {
    const seeded = await createTwoFakeSchools();
    schoolA = seeded.schoolA;
    schoolB = seeded.schoolB;
    demoAdminUserId = seeded.demoAdminUserId;
  });

  afterAll(async () => {
    await cleanupSmokeRecords();
  });

  it("generates grounded lesson note, records edit signal, submits, approves, and isolates School B", async () => {
    const schemes = await listConfirmedSchemes("JSS 1");
    expect(schemes.length).toBeGreaterThanOrEqual(2);
    const scheme = schemes[0]!;

    const note = await generateAndSaveLessonNote(schoolA.id, {
      schemeId: scheme.id,
      authorUserId: demoAdminUserId,
      teacherGuidance: "Include local Lagos examples",
    });
    if (!note) throw new Error("Expected generated lesson note");
    expect(note.status).toBe("draft");

    const submitted = await editAndSubmitLessonNote(schoolA.id, {
      lessonNoteId: note.id,
      teacherUserId: demoAdminUserId,
      editedContent: `${note.generatedContent}\n\n## Teacher Addition\nLocal examples added.`,
      submit: true,
    });
    expect(submitted?.status).toBe("submitted");

    const approved = await reviewLessonNote(schoolA.id, {
      lessonNoteId: note.id,
      reviewerUserId: demoAdminUserId,
      decision: "approved",
      comment: "Well structured.",
    });
    expect(approved?.status).toBe("approved");

    // Edit signal recorded for School A, 0 for School B
    expect(await countEditSignalsForTenant(schoolA.id)).toBe(1);
    expect(await countEditSignalsForTenant(schoolB.id)).toBe(0);

    // School B and unscoped reads see 0 lesson notes
    expect(await listLessonNotes(schoolB.id)).toHaveLength(0);
    expect(await listLessonNotesWithoutTenantContext()).toHaveLength(0);
  });
});
