"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, Card, INPUT_CLS } from "@/components/ui";

export function LoginForm({ schoolName }: { schoolName: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSendOtp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    setIsError(false);
    try {
      const res = await fetch("/api/auth/phone-number/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: phone.trim() }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          message?: string;
          error?: { message?: string };
        } | null;
        setIsError(true);
        setStatus(body?.message ?? body?.error?.message ?? "Failed to send OTP.");
        return;
      }
      setStep("otp");
      setStatus("OTP sent. Check your phone for the 6-digit code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    setIsError(false);
    try {
      const res = await fetch("/api/auth/phone-number/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: phone.trim(), code: code.trim() }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          message?: string;
          error?: { message?: string };
        } | null;
        setIsError(true);
        setStatus(
          body?.message ?? body?.error?.message ?? "Invalid or expired code. Please try again.",
        );
        return;
      }
      router.push("/portal");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <p className="mb-4 text-sm">
        <Link href="/" className="font-medium text-indigo-700 hover:underline">
          &larr; Back to {schoolName}
        </Link>
      </p>
      <Card className="p-6">
        <h1 className="text-xl font-bold text-slate-900">Sign in to {schoolName}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter your registered Nigerian phone number to receive a one-time code.
        </p>

        {step === "phone" ? (
          <form onSubmit={handleSendOtp} className="mt-5 space-y-4">
            <div>
              <label htmlFor="phone" className="block text-sm font-medium text-slate-800">
                Phone number
              </label>
              <input
                id="phone"
                type="tel"
                autoComplete="tel"
                required
                placeholder="08031234567 or +2348031234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <button type="submit" disabled={busy} className={`${BUTTON_PRIMARY_CLS} w-full`}>
              {busy ? "Sending code..." : "Send OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
            <div>
              <label htmlFor="otp" className="block text-sm font-medium text-slate-800">
                6-digit verification code
              </label>
              <input
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <button type="submit" disabled={busy} className={`${BUTTON_PRIMARY_CLS} w-full`}>
              {busy ? "Verifying..." : "Verify & Sign In"}
            </button>
          </form>
        )}

        {status ? (
          <p
            role="status"
            className={`mt-4 rounded-lg px-3 py-2 text-sm ${
              isError ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800"
            }`}
          >
            {status}
          </p>
        ) : null}
      </Card>
    </main>
  );
}
