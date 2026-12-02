"use client";

import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, INPUT_CLS } from "@/components/ui";

export function SchoolFinder({ rootDomain }: { rootDomain: string }) {
  const [slug, setSlug] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleGo(e: FormEvent) {
    e.preventDefault();
    const cleaned = slug.trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(cleaned)) {
      setError("Enter a valid school code (letters, numbers, hyphens).");
      return;
    }
    setError(null);
    const isLocal =
      window.location.hostname === "localhost" || window.location.hostname.endsWith(".localhost");
    const targetUrl = isLocal
      ? `${window.location.protocol}//${cleaned}.localhost:${window.location.port || "3000"}/login`
      : `https://${cleaned}.${rootDomain}/login`;
    window.location.assign(targetUrl);
  }

  return (
    <form onSubmit={handleGo} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="flex-1">
        <label htmlFor="school-slug" className="block text-xs font-medium text-slate-700">
          Already on EduFlows? Enter your school code
        </label>
        <input
          id="school-slug"
          type="text"
          placeholder="e.g. lagos-academy-nwjb99"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          className={INPUT_CLS}
        />
      </div>
      <button type="submit" className={`${BUTTON_PRIMARY_CLS} shrink-0`}>
        Go to Portal
      </button>
      {error ? (
        <p role="alert" className="text-xs text-rose-700 sm:sr-only">
          {error}
        </p>
      ) : null}
    </form>
  );
}
