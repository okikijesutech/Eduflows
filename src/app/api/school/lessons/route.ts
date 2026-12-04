import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { assertFeatureEnabled, FeatureLockedError } from "@/server/billing/entitlements";
import {
  editAndSubmitLessonNote,
  generateAndSaveLessonNote,
  listLessonNotes,
  reviewLessonNote,
} from "@/server/db/ai-lessons";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const lessonActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("generate"),
    schemeId: z.string().uuid(),
    teacherGuidance: z.string().trim().max(500).optional(),
  }),
  z.object({
    kind: z.literal("edit"),
    lessonNoteId: z.string().uuid(),
    editedContent: z.string().trim().min(10).max(20_000),
    submit: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal("review"),
    lessonNoteId: z.string().uuid(),
    decision: z.enum(["approved", "revision_requested"]),
    comment: z.string().trim().max(500).optional().nullable(),
  }),
]);

export async function GET(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(tenant.id, ["admin", "teacher"], request.headers);
  if (!session) return errorResponse("UNAUTHORIZED", "Teacher or admin access required.", 401);

  return okResponse(await listLessonNotes(tenant.id), 200);
}

export async function POST(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(tenant.id, ["admin", "teacher"], request.headers);
  if (!session) return errorResponse("UNAUTHORIZED", "Teacher or admin access required.", 401);

  try {
    assertFeatureEnabled(tenant, "aiLessons");
  } catch (error) {
    if (error instanceof FeatureLockedError) {
      return errorResponse(error.code, error.message, error.status);
    }
    throw error;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = lessonActionSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid lesson note payload.",
      400,
    );
  }

  const data = parsed.data;
  try {
    switch (data.kind) {
      case "generate":
        return okResponse(
          await generateAndSaveLessonNote(tenant.id, {
            schemeId: data.schemeId,
            authorUserId: session.userId,
            teacherGuidance: data.teacherGuidance,
          }),
          201,
        );
      case "edit":
        return okResponse(
          await editAndSubmitLessonNote(tenant.id, {
            lessonNoteId: data.lessonNoteId,
            teacherUserId: session.userId,
            editedContent: data.editedContent,
            submit: data.submit,
          }),
          200,
        );
      case "review":
        if (session.role !== "admin") {
          return errorResponse("FORBIDDEN", "Only school admins can review lesson notes.", 403);
        }
        return okResponse(
          await reviewLessonNote(tenant.id, {
            lessonNoteId: data.lessonNoteId,
            reviewerUserId: session.userId,
            decision: data.decision,
            comment: data.comment,
          }),
          200,
        );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lesson note operation failed.";
    return errorResponse("LESSON_NOTE_ERROR", message, 400);
  }
}
