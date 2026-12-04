"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, BUTTON_SECONDARY_CLS, INPUT_CLS } from "@/components/ui";

export function FeeStructureAndInvoiceForm({
  terms,
  classes,
}: {
  terms: { id: string; name: string }[];
  classes: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  async function handleCreateStructure(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setStatus(null);
    setIsError(false);

    try {
      const res = await fetch("/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "create_structure",
          termId: fd.get("termId"),
          classId: fd.get("classId"),
          title: fd.get("title"),
          amountKobo: Math.round(Number(fd.get("amountNaira")) * 100),
        }),
      });
      const body = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Failed to create fee structure.");
        return;
      }
      setStatus("Fee structure created.");
      form.reset();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateInvoices(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setStatus(null);
    setIsError(false);

    try {
      const res = await fetch("/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "generate_invoices",
          termId: fd.get("termId"),
          classId: fd.get("classId"),
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        data?: { generatedCount: number };
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setIsError(true);
        setStatus(body.error?.message ?? "Failed to generate invoices.");
        return;
      }
      setStatus(`Generated ${body.data?.generatedCount ?? 0} student invoices.`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreateStructure} className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">1. Add Fee Item</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <select name="termId" aria-label="Term" required className={INPUT_CLS}>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select name="classId" aria-label="Class" required className={INPUT_CLS}>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input name="title" placeholder="Title (e.g. Tuition)" required className={INPUT_CLS} />
          <input
            name="amountNaira"
            type="number"
            min="1"
            step="0.01"
            placeholder="Amount (NGN)"
            required
            className={INPUT_CLS}
          />
        </div>
        <button
          type="submit"
          disabled={busy || terms.length === 0 || classes.length === 0}
          className={BUTTON_PRIMARY_CLS}
        >
          Add Fee Structure
        </button>
      </form>

      <form onSubmit={handleGenerateInvoices} className="space-y-3 border-t border-slate-200 pt-4">
        <h3 className="text-sm font-semibold text-slate-900">2. Generate Class Invoices</h3>
        <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
          <select name="termId" aria-label="Invoice Term" required className={INPUT_CLS}>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select name="classId" aria-label="Invoice Class" required className={INPUT_CLS}>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy || terms.length === 0 || classes.length === 0}
            className={BUTTON_SECONDARY_CLS}
          >
            Generate Invoices
          </button>
        </div>
      </form>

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
    </div>
  );
}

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

export function ReserveVirtualAccountForm({
  students,
}: {
  students: { id: string; label: string; name: string }[];
}) {
  const router = useRouter();
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  async function handleReserve(e: FormEvent) {
    e.preventDefault();
    const selected = students.find((s) => s.id === studentId);
    if (!selected) return;
    setBusy(true);
    setStatus(null);
    setIsError(false);

    try {
      const res = await fetch("/api/school/fees/virtual-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: selected.id, studentName: selected.name }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        data?: { bankName: string; accountNumber: string };
        error?: { message: string };
      };
      if (!res.ok || !body.ok || !body.data) {
        setIsError(true);
        setStatus(body.error?.message ?? "Failed to reserve Monnify account.");
        return;
      }
      setStatus(`Reserved ${body.data.bankName} ${body.data.accountNumber} for ${selected.name}.`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleReserve} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="va-student" className="block text-sm font-medium text-slate-800">
            Student
          </label>
          <select
            id="va-student"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className={INPUT_CLS}
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={busy || !studentId} className={BUTTON_SECONDARY_CLS}>
          {busy ? "Reserving..." : "Reserve Virtual Account"}
        </button>
      </div>
      {status ? (
        <p role="status" className={`text-xs ${isError ? "text-rose-700" : "text-emerald-700"}`}>
          {status}
        </p>
      ) : null}
    </form>
  );
}

export function PaystackPayButton({ invoiceId }: { invoiceId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePay() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/school/fees/paystack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        data?: { authorizationUrl: string };
        error?: { message: string };
      };
      if (!res.ok || !body.ok || !body.data?.authorizationUrl) {
        setError(body.error?.message ?? "Could not start Paystack checkout.");
        return;
      }
      window.location.assign(body.data.authorizationUrl);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={handlePay}
        className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
      >
        {busy ? "Redirecting..." : "Pay Online with Paystack"}
      </button>
      {error ? <span className="text-[11px] text-rose-700">{error}</span> : null}
    </div>
  );
}
