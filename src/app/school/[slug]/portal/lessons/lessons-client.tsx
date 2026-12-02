"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, BUTTON_SECONDARY_CLS, INPUT_CLS } from "@/components/ui";
import type { LessonNoteStatus, MembershipRole } from "@/server/db";

export function LessonGeneratorForm({
  schemes,
}: {
  schemes: { id: string; subject: string; topic: string; weekNumber: number }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  async function handleGenerate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setStatus(null);
    setIsError(false);

    try {
      const res = await fetch("/api/school/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "generate",
          schemeId: fd.get("schemeId"),
          teacherGuidance: fd.get("teacherGuidance") || undefined,
        }),
      });
      const body = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Generation failed.");
        return;
      }
      setStatus("Lesson note draft generated.");
      form.reset();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleGenerate} className="space-y-4">
      <div>
        <label htmlFor="schemeId" className="block text-sm font-medium text-slate-800">
          Confirmed JSS 1 Scheme of Work
        </label>
        <select id="schemeId" name="schemeId" required className={INPUT_CLS}>
          {schemes.map((s) => (
            <option key={s.id} value={s.id}>
              Week {s.weekNumber}: {s.subject} — {s.topic}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="teacherGuidance" className="block text-sm font-medium text-slate-800">
          Pedagogical guidance (optional, zero student PII)
        </label>
        <input
          id="teacherGuidance"
          name="teacherGuidance"
          placeholder="e.g. Include local classroom examples"
          className={INPUT_CLS}
        />
      </div>

      <button type="submit" disabled={busy || schemes.length === 0} className={BUTTON_PRIMARY_CLS}>
        {busy ? "Generating..." : "Generate Lesson Note"}
      </button>

      {status ? (
        <p
          role="status"
          className={`rounded-lg px-3 py-2 text-sm ${
            isError ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {status}
        </p>
      ) : null}
    </form>
  );
}

export function LessonNoteActions({
  lessonNoteId,
  status,
  editedContent,
  role,
}: {
  lessonNoteId: string;
  status: LessonNoteStatus;
  editedContent: string;
  role: MembershipRole;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function postAction(payload: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/school/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {status === "draft" || status === "revision_requested" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => postAction({ kind: "edit", lessonNoteId, editedContent, submit: true })}
          className={`${BUTTON_PRIMARY_CLS} min-h-[40px] px-3 py-1.5 text-xs`}
        >
          Submit for Review
        </button>
      ) : null}

      {role === "admin" && status === "submitted" ? (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => postAction({ kind: "review", lessonNoteId, decision: "approved" })}
            className={`${BUTTON_PRIMARY_CLS} min-h-[40px] px-3 py-1.5 text-xs`}
          >
            Approve
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              postAction({
                kind: "review",
                lessonNoteId,
                decision: "revision_requested",
                comment: "Please expand the classroom examples.",
              })
            }
            className={`${BUTTON_SECONDARY_CLS} min-h-[40px] px-3 py-1.5 text-xs`}
          >
            Request Revision
          </button>
        </>
      ) : null}
    </div>
  );
}
