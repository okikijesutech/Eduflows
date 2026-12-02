"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, BUTTON_SECONDARY_CLS, INPUT_CLS } from "@/components/ui";
import type { MembershipRole } from "@/server/db";

export function ReportCardPicker({
  terms,
  students,
  currentTermId,
  currentStudentId,
}: {
  terms: { id: string; name: string }[];
  students: { id: string; label: string }[];
  currentTermId?: string;
  currentStudentId?: string;
}) {
  const router = useRouter();
  const [termId, setTermId] = useState(currentTermId || terms[0]?.id || "");
  const [studentId, setStudentId] = useState(currentStudentId || students[0]?.id || "");

  function handleView(e: FormEvent) {
    e.preventDefault();
    if (!termId || !studentId) return;
    router.push(
      `/portal/results?termId=${encodeURIComponent(termId)}&studentId=${encodeURIComponent(studentId)}`,
    );
  }

  return (
    <form onSubmit={handleView} className="grid gap-3 sm:grid-cols-3 sm:items-end">
      <div>
        <label htmlFor="rc-term" className="block text-sm font-medium text-slate-800">
          Term
        </label>
        <select
          id="rc-term"
          value={termId}
          onChange={(e) => setTermId(e.target.value)}
          className={INPUT_CLS}
        >
          {terms.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="rc-student" className="block text-sm font-medium text-slate-800">
          Student
        </label>
        <select
          id="rc-student"
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
          className={INPUT_CLS}
        >
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!termId || !studentId}
          className={`${BUTTON_PRIMARY_CLS} flex-1`}
        >
          View Report
        </button>
        <button type="button" onClick={() => window.print()} className={BUTTON_SECONDARY_CLS}>
          Print
        </button>
      </div>
    </form>
  );
}

export function ScoreAndPublishControls({
  role,
  terms,
  classArms,
  subjects,
  students,
}: {
  role: MembershipRole;
  terms: { id: string; name: string }[];
  classArms: { id: string; label: string }[];
  subjects: { id: string; name: string }[];
  students: { id: string; label: string; classArmId: string | null }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  async function handleScoreSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const studentId = String(fd.get("studentId"));
    const student = students.find((s) => s.id === studentId);
    const classArmId = student?.classArmId || classArms[0]?.id;

    setBusy(true);
    setStatus(null);
    setIsError(false);
    try {
      const res = await fetch("/api/school/results/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          termId: fd.get("termId"),
          classArmId,
          subjectId: fd.get("subjectId"),
          clientMutationId: `score-${Date.now()}`,
          entries: [
            {
              studentId,
              caScore: Number(fd.get("caScore")),
              examScore: Number(fd.get("examScore")),
            },
          ],
        }),
      });
      const body = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Failed to save score.");
        return;
      }
      setStatus("Score saved.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setStatus(null);
    setIsError(false);
    try {
      const res = await fetch("/api/school/results/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          termId: fd.get("termId"),
          classArmId: fd.get("classArmId"),
        }),
      });
      const body = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Failed to publish results.");
        return;
      }
      setStatus("Term results published for parents and students.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleScoreSubmit} className="space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">Enter Subject Score</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <select name="termId" aria-label="Term" required className={INPUT_CLS}>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select name="subjectId" aria-label="Subject" required className={INPUT_CLS}>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select name="studentId" aria-label="Student" required className={INPUT_CLS}>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
          <div>
            <label htmlFor="ca-score" className="block text-xs font-medium text-slate-700">
              CA Score
            </label>
            <input
              id="ca-score"
              name="caScore"
              type="number"
              inputMode="numeric"
              min="0"
              max="100"
              required
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="exam-score" className="block text-xs font-medium text-slate-700">
              Exam Score
            </label>
            <input
              id="exam-score"
              name="examScore"
              type="number"
              inputMode="numeric"
              min="0"
              max="100"
              required
              className={INPUT_CLS}
            />
          </div>
          <button
            type="submit"
            disabled={busy || terms.length === 0 || subjects.length === 0 || students.length === 0}
            className={BUTTON_PRIMARY_CLS}
          >
            Save Score
          </button>
        </div>
      </form>

      {role === "admin" ? (
        <form onSubmit={handlePublish} className="space-y-3 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">Publish Class Results</h3>
          <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
            <select name="termId" aria-label="Publish Term" required className={INPUT_CLS}>
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select name="classArmId" aria-label="Publish Class Arm" required className={INPUT_CLS}>
              {classArms.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy || terms.length === 0 || classArms.length === 0}
              className={BUTTON_SECONDARY_CLS}
            >
              Publish Results
            </button>
          </div>
        </form>
      ) : null}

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
    </div>
  );
}
