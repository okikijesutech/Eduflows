"use client";

import { useState, type FormEvent } from "react";

export function CsvUploadForm() {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fileInput = form.elements.namedItem("file") as HTMLInputElement | null;
    const file = fileInput?.files?.[0];
    if (!file) return;

    setBusy(true);
    setStatus(null);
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
    <form onSubmit={handleSubmit} style={{ marginTop: "1.5rem" }}>
      <label htmlFor="csv-file">Upload Student &amp; Guardian CSV (max 2,000 rows)</label>
      <input
        id="csv-file"
        name="file"
        type="file"
        accept=".csv,text/csv"
        required
        style={{ display: "block", margin: "0.75rem 0" }}
      />
      <button type="submit" disabled={busy}>
        {busy ? "Importing..." : "Import Roster CSV"}
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}
