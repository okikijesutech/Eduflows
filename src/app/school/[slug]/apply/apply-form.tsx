"use client";

import { useState, type FormEvent } from "react";

export function ApplyForm({ schoolName }: { schoolName: string }) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setStatus(null);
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
    <form onSubmit={handleSubmit} style={{ display: "grid", gap: "0.75rem", maxWidth: 440 }}>
      <input name="firstName" placeholder="Student First Name" required />
      <input name="lastName" placeholder="Student Last Name" required />
      <select name="gender" defaultValue="">
        <option value="">Gender (optional)</option>
        <option value="M">Male</option>
        <option value="F">Female</option>
      </select>
      <input name="targetClassName" placeholder="Target Class (e.g. JSS 1)" required />
      <input name="guardianName" placeholder="Parent/Guardian Full Name" required />
      <input
        name="guardianPhone"
        type="tel"
        placeholder="Parent Phone (e.g. 08031234567)"
        required
      />
      <select name="relationship" defaultValue="guardian">
        <option value="mother">Mother</option>
        <option value="father">Father</option>
        <option value="guardian">Guardian</option>
      </select>
      <button type="submit" disabled={busy}>
        {busy ? "Submitting..." : "Submit Application"}
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}
