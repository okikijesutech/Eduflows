"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, INPUT_CLS } from "@/components/ui";

const MAX_IMAGE_BYTES = 512 * 1024; // 512 kB

function readImageDataUrl(
  file: File,
  onDone: (dataUrl: string) => void,
  onError: (msg: string) => void,
) {
  if (file.size > MAX_IMAGE_BYTES) {
    onError("Image must be 512 kB or smaller.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      onDone(reader.result);
    }
  };
  reader.onerror = () => onError("Failed to read image file.");
  reader.readAsDataURL(file);
}

export function BrandingSettingsForm({
  initial,
}: {
  initial: {
    motto: string | null;
    address: string | null;
    logoDataUrl: string | null;
    stampDataUrl: string | null;
    gradingScale: "waec" | "af";
    caMaxScore: number;
    examMaxScore: number;
  };
}) {
  const router = useRouter();
  const [motto, setMotto] = useState(initial.motto ?? "");
  const [address, setAddress] = useState(initial.address ?? "");
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(initial.logoDataUrl);
  const [stampDataUrl, setStampDataUrl] = useState<string | null>(initial.stampDataUrl);
  const [gradingScale, setGradingScale] = useState<"waec" | "af">(initial.gradingScale);
  const [caMaxScore, setCaMaxScore] = useState(initial.caMaxScore);
  const [examMaxScore, setExamMaxScore] = useState(initial.examMaxScore);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  function handleFileChange(
    e: ChangeEvent<HTMLInputElement>,
    setter: (val: string | null) => void,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus(null);
    setIsError(false);
    readImageDataUrl(
      file,
      (url) => setter(url),
      (msg) => {
        setIsError(true);
        setStatus(msg);
      },
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    setIsError(false);

    try {
      const res = await fetch("/api/school/results/branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          motto: motto.trim() || null,
          address: address.trim() || null,
          logoDataUrl,
          stampDataUrl,
          gradingScale,
          caMaxScore: Number(caMaxScore),
          examMaxScore: Number(examMaxScore),
        }),
      });
      const body = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Failed to save branding settings.");
        return;
      }
      setStatus("Branding & grading settings saved.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <h2 className="text-base font-semibold text-slate-900">School Branding &amp; Grading</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="brand-motto" className="block text-xs font-medium text-slate-700">
            School Motto
          </label>
          <input
            id="brand-motto"
            type="text"
            value={motto}
            onChange={(e) => setMotto(e.target.value)}
            placeholder="e.g. Excellence & Integrity"
            className={INPUT_CLS}
          />
        </div>
        <div>
          <label htmlFor="brand-address" className="block text-xs font-medium text-slate-700">
            School Address
          </label>
          <input
            id="brand-address"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="e.g. 14 Allen Avenue, Ikeja, Lagos"
            className={INPUT_CLS}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="brand-scale" className="block text-xs font-medium text-slate-700">
            Grading Scale
          </label>
          <select
            id="brand-scale"
            value={gradingScale}
            onChange={(e) => setGradingScale(e.target.value as "waec" | "af")}
            className={INPUT_CLS}
          >
            <option value="waec">WAEC (A1–F9)</option>
            <option value="af">Standard (A–F)</option>
          </select>
        </div>
        <div>
          <label htmlFor="brand-ca" className="block text-xs font-medium text-slate-700">
            CA Max Score
          </label>
          <input
            id="brand-ca"
            type="number"
            min={0}
            max={100}
            value={caMaxScore}
            onChange={(e) => setCaMaxScore(Number(e.target.value))}
            className={INPUT_CLS}
          />
        </div>
        <div>
          <label htmlFor="brand-exam" className="block text-xs font-medium text-slate-700">
            Exam Max Score
          </label>
          <input
            id="brand-exam"
            type="number"
            min={0}
            max={100}
            value={examMaxScore}
            onChange={(e) => setExamMaxScore(Number(e.target.value))}
            className={INPUT_CLS}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="brand-logo" className="block text-xs font-medium text-slate-700">
            School Logo (PNG/JPEG/WebP, max 512 kB)
          </label>
          <input
            id="brand-logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => handleFileChange(e, setLogoDataUrl)}
            className="mt-1 block w-full text-xs text-slate-600"
          />
        </div>
        <div>
          <label htmlFor="brand-stamp" className="block text-xs font-medium text-slate-700">
            Principal Stamp (PNG/JPEG/WebP, max 512 kB)
          </label>
          <input
            id="brand-stamp"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => handleFileChange(e, setStampDataUrl)}
            className="mt-1 block w-full text-xs text-slate-600"
          />
        </div>
      </div>

      {status ? (
        <p role="status" className={`text-xs ${isError ? "text-rose-700" : "text-emerald-700"}`}>
          {status}
        </p>
      ) : null}

      <button type="submit" disabled={busy} className={BUTTON_PRIMARY_CLS}>
        {busy ? "Saving..." : "Save Branding & Grading"}
      </button>
    </form>
  );
}
