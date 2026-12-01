"use client";

import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, INPUT_CLS } from "@/components/ui";

export function ApplyForm({ schoolName }: { schoolName: string }) {
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setStatus(null);
    setIsError(false);
    try {
      const res = await fetch("/api/school/admissions/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: fd.get("firstName"),
          lastName: fd.get("lastName"),
          gender: fd.get("gender") || null,
          targetClassName: fd.get("targetClassName"),
          guardianName: fd.get("guardianName"),
          guardianPhone: fd.get("guardianPhone"),
          relationship: fd.get("relationship") || "guardian",
        }),
      });
      const body = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Submission failed.");
        return;
      }
      setStatus(`Application submitted to ${schoolName}. The school will contact you.`);
      form.reset();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="firstName" className="block text-sm font-medium text-slate-800">
            Student First Name
          </label>
          <input id="firstName" name="firstName" required className={INPUT_CLS} />
        </div>
        <div>
          <label htmlFor="lastName" className="block text-sm font-medium text-slate-800">
            Student Last Name
          </label>
          <input id="lastName" name="lastName" required className={INPUT_CLS} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="gender" className="block text-sm font-medium text-slate-800">
            Gender (optional)
          </label>
          <select id="gender" name="gender" defaultValue="" className={INPUT_CLS}>
            <option value="">Select gender</option>
            <option value="M">Male</option>
            <option value="F">Female</option>
          </select>
        </div>
        <div>
          <label htmlFor="targetClassName" className="block text-sm font-medium text-slate-800">
            Target Class
          </label>
          <input
            id="targetClassName"
            name="targetClassName"
            placeholder="e.g. JSS 1"
            required
            className={INPUT_CLS}
          />
        </div>
      </div>

      <div>
        <label htmlFor="guardianName" className="block text-sm font-medium text-slate-800">
          Parent / Guardian Full Name
        </label>
        <input id="guardianName" name="guardianName" required className={INPUT_CLS} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="guardianPhone" className="block text-sm font-medium text-slate-800">
            Parent Phone Number
          </label>
          <input
            id="guardianPhone"
            name="guardianPhone"
            type="tel"
            autoComplete="tel"
            placeholder="08031234567"
            required
            className={INPUT_CLS}
          />
        </div>
        <div>
          <label htmlFor="relationship" className="block text-sm font-medium text-slate-800">
            Relationship
          </label>
          <select
            id="relationship"
            name="relationship"
            defaultValue="guardian"
            className={INPUT_CLS}
          >
            <option value="mother">Mother</option>
            <option value="father">Father</option>
            <option value="guardian">Guardian</option>
          </select>
        </div>
      </div>

      <button type="submit" disabled={busy} className={`${BUTTON_PRIMARY_CLS} w-full`}>
        {busy ? "Submitting..." : "Submit Application"}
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
