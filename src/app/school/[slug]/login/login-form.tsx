"use client";

import { useState, type FormEvent } from "react";

export function LoginForm({ schoolName }: { schoolName: string }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSendOtp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/auth/phone-number/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: phone }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setStatus(body?.error?.message ?? "Failed to send OTP.");
        return;
      }
      setStep("otp");
      setStatus("OTP sent. Check your phone.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/auth/phone-number/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: phone, code }),
      });
      if (!res.ok) {
        setStatus("Invalid or expired code.");
        return;
      }
      window.location.href = "/portal";
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      style={{ maxWidth: 420, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <h1>Sign in to {schoolName}</h1>
      {step === "phone" ? (
        <form onSubmit={handleSendOtp}>
          <label htmlFor="phone">Phone number</label>
          <input
            id="phone"
            type="tel"
            required
            placeholder="+2348031234567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            style={{ display: "block", width: "100%", padding: "0.5rem", margin: "0.5rem 0 1rem" }}
          />
          <button type="submit" disabled={busy}>
            {busy ? "Sending..." : "Send OTP"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp}>
          <label htmlFor="otp">6-digit code</label>
          <input
            id="otp"
            type="text"
            inputMode="numeric"
            required
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            style={{ display: "block", width: "100%", padding: "0.5rem", margin: "0.5rem 0 1rem" }}
          />
          <button type="submit" disabled={busy}>
            {busy ? "Verifying..." : "Verify & Sign In"}
          </button>
        </form>
      )}
      {status ? <p role="status">{status}</p> : null}
    </main>
  );
}
