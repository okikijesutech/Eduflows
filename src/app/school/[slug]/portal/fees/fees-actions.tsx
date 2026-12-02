"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, INPUT_CLS } from "@/components/ui";

export function ManualPaymentForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const amountNaira = Number(fd.get("amountNaira"));
    setBusy(true);
    setStatus(null);
    setIsError(false);

    try {
      const res = await fetch("/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "manual_payment",
          invoiceId: fd.get("invoiceId"),
          amountKobo: Math.round(amountNaira * 100),
          channel: fd.get("channel") || "bank_transfer",
          providerRef: fd.get("providerRef"),
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        data?: { applied: boolean; status: string };
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Failed to record payment.");
        return;
      }
      setStatus(
        body.data?.applied
          ? `Payment recorded (invoice status: ${body.data.status}).`
          : "Duplicate reference ignored (already recorded).",
      );
      form.reset();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="invoiceId" className="block text-sm font-medium text-slate-800">
            Invoice ID (UUID)
          </label>
          <input id="invoiceId" name="invoiceId" required className={INPUT_CLS} />
        </div>
        <div>
          <label htmlFor="amountNaira" className="block text-sm font-medium text-slate-800">
            Amount (NGN)
          </label>
          <input
            id="amountNaira"
            name="amountNaira"
            type="number"
            min="1"
            step="0.01"
            required
            className={INPUT_CLS}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="channel" className="block text-sm font-medium text-slate-800">
            Channel
          </label>
          <select id="channel" name="channel" defaultValue="bank_transfer" className={INPUT_CLS}>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="cash">Cash</option>
          </select>
        </div>
        <div>
          <label htmlFor="providerRef" className="block text-sm font-medium text-slate-800">
            Receipt / Transfer Reference
          </label>
          <input id="providerRef" name="providerRef" required className={INPUT_CLS} />
        </div>
      </div>

      <button type="submit" disabled={busy} className={BUTTON_PRIMARY_CLS}>
        {busy ? "Recording..." : "Record Manual Payment"}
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
