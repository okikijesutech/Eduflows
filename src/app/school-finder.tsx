"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, INPUT_CLS } from "@/components/ui";

interface SchoolMatch {
  slug: string;
  name: string;
}

function buildSchoolUrl(slug: string, rootDomain: string, path = "/"): string {
  const isLocal =
    window.location.hostname === "localhost" || window.location.hostname.endsWith(".localhost");
  return isLocal
    ? `${window.location.protocol}//${slug}.localhost:${window.location.port || "3000"}${path}`
    : `https://${slug}.${rootDomain}${path}`;
}

export function SchoolFinder({ rootDomain }: { rootDomain: string }) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<SchoolMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/schools/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const body = (await res.json()) as {
          ok?: boolean;
          data?: { schools?: SchoolMatch[] };
        };
        if (body?.ok && Array.isArray(body.data?.schools)) {
          setMatches(body.data.schools);
        }
      } catch {
        // Ignore aborted requests
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function navigateToSchool(slug: string) {
    window.location.assign(buildSchoolUrl(slug, rootDomain, "/"));
  }

  function handleGo(e: FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setError("Enter your school name or code to continue.");
      return;
    }

    if (matches.length === 1 && matches[0]) {
      setError(null);
      navigateToSchool(matches[0].slug);
      return;
    }

    const cleaned = trimmed.toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(cleaned)) {
      setError(
        matches.length > 1
          ? "Select your school from the list below."
          : "No matching school found. Try your school name or a valid code (letters, numbers, hyphens).",
      );
      return;
    }

    setError(null);
    navigateToSchool(cleaned);
  }

  return (
    <div className="mt-4">
      <form onSubmit={handleGo} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="relative flex-1">
          <label htmlFor="school-slug" className="block text-xs font-medium text-slate-700">
            Already on EduFlows? Find your school portal
          </label>
          <input
            id="school-slug"
            type="text"
            autoComplete="off"
            placeholder="Search by school name or code (e.g. Lagos Academy)"
            value={query}
            onChange={(e) => {
              const next = e.target.value;
              setQuery(next);
              if (next.trim().length < 2) {
                setMatches([]);
                setSearching(false);
              }
              if (error) setError(null);
            }}
            className={INPUT_CLS}
          />
        </div>
        <button type="submit" className={`${BUTTON_PRIMARY_CLS} shrink-0`}>
          Go to Portal
        </button>
      </form>

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : null}

      {searching ? <p className="mt-2 text-xs text-slate-500">Searching schools...</p> : null}

      {matches.length > 0 ? (
        <ul
          aria-label="Matching schools"
          className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          {matches.map((school) => (
            <li key={school.slug}>
              <button
                type="button"
                onClick={() => navigateToSchool(school.slug)}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-indigo-50"
              >
                <span className="font-medium text-slate-900">{school.name}</span>
                <span className="shrink-0 font-mono text-xs text-indigo-700">{school.slug}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
