"use client";

import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS } from "@/components/ui";

export function CsvUploadForm() {
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fileInput = form.elements.namedItem("file") as HTMLInputElement | null;
    const file = fileInput?.files?.[0];
    if (!file) return;

    setBusy(true);
    setStatus(null);
    setIsError(false);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/school/roster/import", {
        method: "POST",
        body: formData,
      });
      const body = (await res.json()) as {
        ok: boolean;
        data?: { upsertedStudents: number; upsertedGuardians: number };
        error?: { message: string };
      };

      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Import failed.");
        return;
      }

      setStatus(
        `Imported ${body.data?.upsertedStudents ?? 0} students and ${body.data?.upsertedGuardians ?? 0} guardian links.`,
      );
      form.reset();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <div>
        <label htmlFor="csv-file" className="block text-sm font-medium text-slate-800">
          Student &amp; Guardian CSV (max 2,000 rows, 2 MB)
        </label>
        <input
          id="csv-file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          required
          className="mt-2 block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-indigo-700"
        />
      </div>
      <button type="submit" disabled={busy} className={BUTTON_PRIMARY_CLS}>
        {busy ? "Importing..." : "Import Roster CSV"}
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
