"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Badge, BUTTON_PRIMARY_CLS, Card, INPUT_CLS } from "@/components/ui";

type Tier = "free" | "pro" | "enterprise";

function toSlugPreview(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/g, "");
}

interface SlugCheckState {
  checking: boolean;
  available: boolean | null;
  reason?: "ok" | "invalid" | "reserved" | "taken";
  suggestions: string[];
}

export function PilotForm({ initialTier, rootDomain }: { initialTier: Tier; rootDomain: string }) {
  const [schoolName, setSchoolName] = useState("");
  const [cityState, setCityState] = useState("");
  const [desiredSlug, setDesiredSlug] = useState("");
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [estimatedStudents, setEstimatedStudents] = useState("250");
  const [requestedTier, setRequestedTier] = useState<Tier>(initialTier);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  const [slugCheck, setSlugCheck] = useState<SlugCheckState>({
    checking: false,
    available: null,
    suggestions: [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    applicationId: string;
    desiredSlug: string;
  } | null>(null);

  useEffect(() => {
    const trimmed = desiredSlug.trim();
    if (trimmed.length < 3) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSlugCheck((prev) => ({ ...prev, checking: true }));
      try {
        const params = new URLSearchParams({ slug: trimmed });
        if (cityState.trim()) params.set("city", cityState.trim());
        const res = await fetch(`/api/pilot/slug-check?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const body = (await res.json()) as {
          ok?: boolean;
          data?: {
            available: boolean;
            reason: "ok" | "invalid" | "reserved" | "taken";
            suggestions: string[];
          };
        };
        if (body?.ok && body.data) {
          setSlugCheck({
            checking: false,
            available: body.data.available,
            reason: body.data.reason,
            suggestions: body.data.suggestions ?? [],
          });
        }
      } catch {
        // Ignore aborted requests
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [desiredSlug, cityState]);

  function handleSchoolNameChange(value: string) {
    setSchoolName(value);
    if (!slugEditedManually) {
      const next = toSlugPreview(value);
      setDesiredSlug(next);
      if (next.length < 3) {
        setSlugCheck({ checking: false, available: null, suggestions: [] });
      }
    }
  }

  function handleSlugChange(value: string) {
    setSlugEditedManually(true);
    const cleaned = value.toLowerCase().replace(/[^a-z0-9-]/g, "");
    setDesiredSlug(cleaned);
    if (cleaned.trim().length < 3) {
      setSlugCheck({ checking: false, available: null, suggestions: [] });
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/pilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolName,
          cityState,
          desiredSlug,
          estimatedStudents: Number(estimatedStudents),
          requestedTier,
          contactName,
          contactPhone,
          contactEmail,
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: { applicationId: string; desiredSlug: string };
        error?: { message?: string; suggestions?: string[] };
      } | null;

      if (!res.ok || !body?.ok || !body.data) {
        if (Array.isArray(body?.error?.suggestions)) {
          setSlugCheck({
            checking: false,
            available: false,
            reason: "taken",
            suggestions: body.error.suggestions,
          });
        }
        setError(body?.error?.message ?? "Could not submit your application. Please try again.");
        return;
      }

      setSubmitted({
        applicationId: body.data.applicationId,
        desiredSlug: body.data.desiredSlug,
      });
    } finally {
      setBusy(false);
    }
  }

  if (submitted) {
    return (
      <Card className="p-6 sm:p-8">
        <Badge tone="emerald">Application Received</Badge>
        <h2 className="mt-3 text-2xl font-bold text-slate-900">
          Your pilot application is in the queue!
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Reference ID: <span className="font-mono font-semibold">{submitted.applicationId}</span>
        </p>
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <p>
            Reserved portal address requested:{" "}
            <span className="font-mono font-semibold text-indigo-700">
              {submitted.desiredSlug}.{rootDomain}
            </span>
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Our onboarding team will review your details, provision your dedicated school portal,
            and reach out on <span className="font-medium">{contactPhone}</span> within 24 hours.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/" className={BUTTON_PRIMARY_CLS}>
            Back to EduFlows Home
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="schoolName" className="block text-sm font-medium text-slate-800">
              School Name
            </label>
            <input
              id="schoolName"
              type="text"
              required
              placeholder="e.g. Royal Gate Academy"
              value={schoolName}
              onChange={(e) => handleSchoolNameChange(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="cityState" className="block text-sm font-medium text-slate-800">
              City &amp; State
            </label>
            <input
              id="cityState"
              type="text"
              required
              placeholder="e.g. Ikeja, Lagos"
              value={cityState}
              onChange={(e) => setCityState(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="desiredSlug" className="block text-sm font-medium text-slate-800">
            Preferred School Web Address
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              id="desiredSlug"
              type="text"
              required
              placeholder="royal-gate-academy"
              value={desiredSlug}
              onChange={(e) => handleSlugChange(e.target.value)}
              className={INPUT_CLS}
            />
            <span className="shrink-0 font-mono text-xs text-slate-500">.{rootDomain}</span>
          </div>
          {slugCheck.checking ? (
            <p className="mt-1.5 text-xs text-slate-500">Checking availability...</p>
          ) : slugCheck.available === true ? (
            <p className="mt-1.5 text-xs font-medium text-emerald-700">
              Available: {desiredSlug}.{rootDomain}
            </p>
          ) : slugCheck.available === false ? (
            <div className="mt-1.5 space-y-1.5">
              <p className="text-xs font-medium text-rose-700">
                {slugCheck.reason === "reserved"
                  ? "This subdomain is reserved."
                  : slugCheck.reason === "taken"
                    ? "That school address is already taken."
                    : "Use at least 3 lowercase letters, numbers, or hyphens."}
              </p>
              {slugCheck.suggestions.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-600">Try:</span>
                  {slugCheck.suggestions.map((alt) => (
                    <button
                      key={alt}
                      type="button"
                      onClick={() => handleSlugChange(alt)}
                      className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 font-mono text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      {alt}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="estimatedStudents" className="block text-sm font-medium text-slate-800">
              Estimated Students
            </label>
            <input
              id="estimatedStudents"
              type="number"
              min={1}
              max={50000}
              required
              value={estimatedStudents}
              onChange={(e) => setEstimatedStudents(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="requestedTier" className="block text-sm font-medium text-slate-800">
              Plan
            </label>
            <select
              id="requestedTier"
              value={requestedTier}
              onChange={(e) => setRequestedTier(e.target.value as Tier)}
              className={INPUT_CLS}
            >
              <option value="free">Free (up to 150 students)</option>
              <option value="pro">Pro Pilot (₦25,000/term, up to 1,500 students)</option>
              <option value="enterprise">Enterprise (Multi-campus)</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="contactName" className="block text-sm font-medium text-slate-800">
              Proprietor / Admin Name
            </label>
            <input
              id="contactName"
              type="text"
              required
              placeholder="e.g. Mrs. Adebayo"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="contactPhone" className="block text-sm font-medium text-slate-800">
              Phone Number (used for OTP sign-in)
            </label>
            <input
              id="contactPhone"
              type="tel"
              required
              placeholder="08055551234"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="contactEmail" className="block text-sm font-medium text-slate-800">
            Email Address (optional)
          </label>
          <input
            id="contactEmail"
            type="email"
            placeholder="proprietor@school.ng"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            className={INPUT_CLS}
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        ) : null}

        <button type="submit" disabled={busy} className={`${BUTTON_PRIMARY_CLS} w-full`}>
          {busy ? "Submitting application..." : "Submit Pilot Application"}
        </button>
      </form>
    </Card>
  );
}
