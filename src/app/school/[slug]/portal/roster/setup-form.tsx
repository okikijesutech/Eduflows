"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, INPUT_CLS } from "@/components/ui";

export function RosterSetupForm({ sessions }: { sessions: { id: string; name: string }[] }) {
  const router = useRouter();
  const [kind, setKind] = useState<"session" | "term" | "class_arm" | "subject" | "staff">(
    "class_arm",
  );
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setStatus(null);
    setIsError(false);

    let payload: Record<string, unknown> = { kind };
    if (kind === "session") {
      payload = { kind, name: fd.get("name"), isActive: true };
    } else if (kind === "term") {
      payload = { kind, sessionId: fd.get("sessionId"), name: fd.get("name"), isActive: true };
    } else if (kind === "class_arm") {
      payload = { kind, className: fd.get("className"), armName: fd.get("armName") };
    } else if (kind === "subject") {
      payload = { kind, code: fd.get("code"), name: fd.get("name") };
    } else if (kind === "staff") {
      payload = {
        kind,
        staffNo: fd.get("staffNo"),
        fullName: fd.get("fullName"),
        phoneNumber: fd.get("phoneNumber"),
        roleTitle: fd.get("roleTitle") || "Teacher",
      };
    }

    try {
      const res = await fetch("/api/school/roster/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Setup failed.");
        return;
      }
      setStatus(
        kind === "staff"
          ? "Staff profile saved & teacher portal login enabled."
          : "Academic record saved.",
      );
      form.reset();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="setup-kind" className="block text-sm font-medium text-slate-800">
          What would you like to add?
        </label>
        <select
          id="setup-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as typeof kind)}
          className={INPUT_CLS}
        >
          <option value="session">Academic Session (e.g. 2026/2027)</option>
          <option value="term">Term (First / Second / Third)</option>
          <option value="class_arm">Class &amp; Arm (e.g. JSS 1 A)</option>
          <option value="subject">Subject (e.g. MTH101)</option>
          <option value="staff">Teacher / Staff (auto-creates login)</option>
        </select>
      </div>

      {kind === "session" ? (
        <div>
          <label htmlFor="s-name" className="block text-sm font-medium text-slate-800">
            Session Name
          </label>
          <input id="s-name" name="name" placeholder="2026/2027" required className={INPUT_CLS} />
        </div>
      ) : null}

      {kind === "term" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="t-session" className="block text-sm font-medium text-slate-800">
              Session
            </label>
            <select id="t-session" name="sessionId" required className={INPUT_CLS}>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="t-name" className="block text-sm font-medium text-slate-800">
              Term
            </label>
            <select id="t-name" name="name" required className={INPUT_CLS}>
              <option value="First Term">First Term</option>
              <option value="Second Term">Second Term</option>
              <option value="Third Term">Third Term</option>
            </select>
          </div>
        </div>
      ) : null}

      {kind === "class_arm" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="c-name" className="block text-sm font-medium text-slate-800">
              Class
            </label>
            <input
              id="c-name"
              name="className"
              placeholder="JSS 1"
              required
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="a-name" className="block text-sm font-medium text-slate-800">
              Arm
            </label>
            <input id="a-name" name="armName" placeholder="A" required className={INPUT_CLS} />
          </div>
        </div>
      ) : null}

      {kind === "subject" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-code" className="block text-sm font-medium text-slate-800">
              Subject Code
            </label>
            <input id="sub-code" name="code" placeholder="MTH101" required className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="sub-name" className="block text-sm font-medium text-slate-800">
              Subject Name
            </label>
            <input
              id="sub-name"
              name="name"
              placeholder="Mathematics"
              required
              className={INPUT_CLS}
            />
          </div>
        </div>
      ) : null}

      {kind === "staff" ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="st-no" className="block text-sm font-medium text-slate-800">
              Staff No
            </label>
            <input id="st-no" name="staffNo" placeholder="STF-001" required className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="st-name" className="block text-sm font-medium text-slate-800">
              Full Name
            </label>
            <input
              id="st-name"
              name="fullName"
              placeholder="Mrs. Adebayo"
              required
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="st-phone" className="block text-sm font-medium text-slate-800">
              Phone Number
            </label>
            <input
              id="st-phone"
              name="phoneNumber"
              type="tel"
              placeholder="08031234567"
              required
              className={INPUT_CLS}
            />
          </div>
        </div>
      ) : null}

      <button type="submit" disabled={busy} className={BUTTON_PRIMARY_CLS}>
        {busy ? "Saving..." : "Save"}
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
