import { and, eq, sql } from "drizzle-orm";
import { computeGrade, computePositions } from "@/server/results/grading";
import { withTenant } from "./rls";
import {
  classArms,
  classes,
  schoolBranding,
  students,
  subjectScores,
  subjects,
  tenants,
  termResultPublications,
  terms,
  type GradingScale,
} from "./schema";

export interface ScoreEntryInput {
  studentId: string;
  caScore: number;
  examScore: number;
}

export async function getSchoolBranding(tenantId: string) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(schoolBranding)
      .where(eq(schoolBranding.tenantId, tenantId))
      .limit(1);

    return (
      row ?? {
        tenantId,
        motto: null,
        address: null,
        logoDataUrl: null,
        stampDataUrl: null,
        gradingScale: "waec" as GradingScale,
        caMaxScore: 40,
        examMaxScore: 60,
        updatedAt: new Date(),
      }
    );
  });
}

export async function upsertSchoolBranding(
  tenantId: string,
  input: {
    motto?: string | null;
    address?: string | null;
    logoDataUrl?: string | null;
    stampDataUrl?: string | null;
    gradingScale?: GradingScale;
    caMaxScore?: number;
    examMaxScore?: number;
  },
) {
  return withTenant(tenantId, async (tx) => {
    const caMax = input.caMaxScore ?? 40;
    const examMax = input.examMaxScore ?? 60;
    if (caMax + examMax !== 100) {
      throw new Error("caMaxScore + examMaxScore must equal 100.");
    }

    const [row] = await tx
      .insert(schoolBranding)
      .values({
        tenantId,
        motto: input.motto ?? null,
        address: input.address ?? null,
        logoDataUrl: input.logoDataUrl ?? null,
        stampDataUrl: input.stampDataUrl ?? null,
        gradingScale: input.gradingScale ?? "waec",
        caMaxScore: caMax,
        examMaxScore: examMax,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schoolBranding.tenantId,
        set: {
          motto: input.motto ?? null,
          address: input.address ?? null,
          logoDataUrl: input.logoDataUrl ?? null,
          stampDataUrl: input.stampDataUrl ?? null,
          gradingScale: input.gradingScale ?? "waec",
          caMaxScore: caMax,
          examMaxScore: examMax,
          updatedAt: new Date(),
        },
      })
      .returning();

    return row;
  });
}

export async function recordSubjectScoresBatch(
  tenantId: string,
  input: {
    termId: string;
    classArmId: string;
    subjectId: string;
    enteredByUserId: string;
    clientMutationId: string;
    entries: ScoreEntryInput[];
  },
): Promise<{ savedCount: number }> {
  if (input.entries.length === 0) {
    return { savedCount: 0 };
  }

  return withTenant(tenantId, async (tx) => {
    const [branding] = await tx
      .select()
      .from(schoolBranding)
      .where(eq(schoolBranding.tenantId, tenantId))
      .limit(1);

    const scale: GradingScale = branding?.gradingScale ?? "waec";
    const caMax = branding?.caMaxScore ?? 40;
    const examMax = branding?.examMaxScore ?? 60;

    const values = input.entries.map((e) => {
      if (e.caScore < 0 || e.caScore > caMax || e.examScore < 0 || e.examScore > examMax) {
        throw new Error(`Scores out of bounds (CA max ${caMax}, Exam max ${examMax}).`);
      }
      const total = e.caScore + e.examScore;
      const { grade, remark } = computeGrade(total, scale);
      return {
        tenantId,
        termId: input.termId,
        classArmId: input.classArmId,
        subjectId: input.subjectId,
        studentId: e.studentId,
        caScore: e.caScore,
        examScore: e.examScore,
        totalScore: total,
        grade,
        remark,
        enteredBy: input.enteredByUserId,
        clientMutationId: input.clientMutationId,
        updatedAt: new Date(),
      };
    });

    const saved = await tx
      .insert(subjectScores)
      .values(values)
      .onConflictDoUpdate({
        target: [
          subjectScores.tenantId,
          subjectScores.termId,
          subjectScores.subjectId,
          subjectScores.studentId,
        ],
        set: {
          caScore: sql`excluded.ca_score`,
          examScore: sql`excluded.exam_score`,
          totalScore: sql`excluded.total_score`,
          grade: sql`excluded.grade`,
          remark: sql`excluded.remark`,
          enteredBy: sql`excluded.entered_by`,
          clientMutationId: sql`excluded.client_mutation_id`,
          updatedAt: sql`excluded.updated_at`,
        },
      })
      .returning({ id: subjectScores.id });

    return { savedCount: saved.length };
  });
}

export async function publishTermResults(
  tenantId: string,
  input: { termId: string; classArmId: string; publishedByUserId: string },
) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .insert(termResultPublications)
      .values({
        tenantId,
        termId: input.termId,
        classArmId: input.classArmId,
        publishedBy: input.publishedByUserId,
      })
      .onConflictDoUpdate({
        target: [
          termResultPublications.tenantId,
          termResultPublications.termId,
          termResultPublications.classArmId,
        ],
        set: {
          publishedBy: input.publishedByUserId,
          publishedAt: new Date(),
        },
      })
      .returning();

    return row;
  });
}

export async function getStudentReportCard(
  tenantId: string,
  input: {
    termId: string;
    studentId: string;
    enforcePublished: boolean;
    allowedStudentIds?: string[];
  },
) {
  if (input.allowedStudentIds && !input.allowedStudentIds.includes(input.studentId)) {
    return null;
  }

  return withTenant(tenantId, async (tx) => {
    const [tenantRow] = await tx
      .select({ name: tenants.name, slug: tenants.slug })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    const [student] = await tx
      .select({
        id: students.id,
        admissionNo: students.admissionNo,
        firstName: students.firstName,
        lastName: students.lastName,
        classArmId: students.classArmId,
      })
      .from(students)
      .where(and(eq(students.tenantId, tenantId), eq(students.id, input.studentId)))
      .limit(1);

    if (!student || !student.classArmId) {
      return null;
    }

    const [publication] = await tx
      .select()
      .from(termResultPublications)
      .where(
        and(
          eq(termResultPublications.tenantId, tenantId),
          eq(termResultPublications.termId, input.termId),
          eq(termResultPublications.classArmId, student.classArmId),
        ),
      )
      .limit(1);

    if (input.enforcePublished && !publication) {
      return null;
    }

    const [branding] = await tx
      .select()
      .from(schoolBranding)
      .where(eq(schoolBranding.tenantId, tenantId))
      .limit(1);

    const [termRow] = await tx
      .select({ name: terms.name })
      .from(terms)
      .where(eq(terms.id, input.termId))
      .limit(1);

    const [armRow] = await tx
      .select({ armName: classArms.name, className: classes.name })
      .from(classArms)
      .innerJoin(classes, eq(classArms.classId, classes.id))
      .where(eq(classArms.id, student.classArmId))
      .limit(1);

    const scores = await tx
      .select({
        subjectCode: subjects.code,
        subjectName: subjects.name,
        caScore: subjectScores.caScore,
        examScore: subjectScores.examScore,
        totalScore: subjectScores.totalScore,
        grade: subjectScores.grade,
        remark: subjectScores.remark,
      })
      .from(subjectScores)
      .innerJoin(subjects, eq(subjectScores.subjectId, subjects.id))
      .where(
        and(
          eq(subjectScores.tenantId, tenantId),
          eq(subjectScores.termId, input.termId),
          eq(subjectScores.studentId, student.id),
        ),
      );

    // Compute class-arm position across all students in the same arm & term
    const armTotals = await tx
      .select({
        studentId: subjectScores.studentId,
        total: sql<number>`sum(${subjectScores.totalScore})::int`,
      })
      .from(subjectScores)
      .where(
        and(
          eq(subjectScores.tenantId, tenantId),
          eq(subjectScores.termId, input.termId),
          eq(subjectScores.classArmId, student.classArmId),
        ),
      )
      .groupBy(subjectScores.studentId);

    const positions = computePositions(
      armTotals.map((r) => ({ id: r.studentId, score: Number(r.total) })),
    );

    const grandTotal = scores.reduce((sum, s) => sum + s.totalScore, 0);
    const average = scores.length > 0 ? Number((grandTotal / scores.length).toFixed(2)) : 0;

    return {
      school: {
        name: tenantRow?.name ?? "",
        motto: branding?.motto ?? null,
        address: branding?.address ?? null,
        logoDataUrl: branding?.logoDataUrl ?? null,
        stampDataUrl: branding?.stampDataUrl ?? null,
      },
      termName: termRow?.name ?? "",
      className: armRow ? `${armRow.className} ${armRow.armName}` : "",
      student: {
        id: student.id,
        admissionNo: student.admissionNo,
        fullName: `${student.firstName} ${student.lastName}`,
      },
      published: Boolean(publication),
      scores,
      summary: {
        grandTotal,
        average,
        position: positions.get(student.id) ?? null,
        classSize: armTotals.length,
      },
    };
  });
}
