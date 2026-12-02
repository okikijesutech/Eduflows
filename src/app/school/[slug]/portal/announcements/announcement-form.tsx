"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, INPUT_CLS } from "@/components/ui";

export function AnnouncementForm() {
  const router = useRouter();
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

    try {
      const res = await fetch("/api/school/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: fd.get("title"),
          body: fd.get("body"),
          audience: fd.get("audience") || "all",
        }),
      });
      const body = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Failed to publish announcement.");
        return;
      }
      setStatus("Announcement published.");
      form.reset();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="ann-title" className="block text-sm font-medium text-slate-800">
            Title
          </label>
          <input id="ann-title" name="title" required className={INPUT_CLS} />
        </div>
        <div>
          <label htmlFor="ann-audience" className="block text-sm font-medium text-slate-800">
            Audience
          </label>
          <select id="ann-audience" name="audience" defaultValue="all" className={INPUT_CLS}>
            <option value="all">All</option>
            <option value="parents">Parents</option>
            <option value="staff">Staff</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="ann-body" className="block text-sm font-medium text-slate-800">
          Message
        </label>
        <textarea
          id="ann-body"
          name="body"
          rows={3}
          required
          className={`${INPUT_CLS} min-h-[96px]`}
        />
      </div>

      <button type="submit" disabled={busy} className={BUTTON_PRIMARY_CLS}>
        {busy ? "Publishing..." : "Publish Announcement"}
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
