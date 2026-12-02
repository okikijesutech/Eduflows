"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BUTTON_PRIMARY_CLS, BUTTON_SECONDARY_CLS } from "@/components/ui";
import type { ApplicationStatus } from "@/server/db";

export function AdmissionsRowActions({
  applicationId,
  status,
}: {
  applicationId: string;
  status: ApplicationStatus;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function sendAction(payload: Record<string, unknown>) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/school/admissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as {
        ok: boolean;
        data?: { admissionNo?: string };
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setMessage(body.error?.message ?? "Action failed.");
        return;
      }
      if (body.data?.admissionNo) {
        setMessage(`Enrolled with ${body.data.admissionNo}`);
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "pending" || status === "shortlisted" ? (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => sendAction({ kind: "review", applicationId, status: "admitted" })}
            className={`${BUTTON_PRIMARY_CLS} min-h-[40px] px-3 py-1.5 text-xs`}
          >
            Admit
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => sendAction({ kind: "review", applicationId, status: "rejected" })}
            className={`${BUTTON_SECONDARY_CLS} min-h-[40px] px-3 py-1.5 text-xs`}
          >
            Reject
          </button>
        </>
      ) : null}

      {status === "admitted" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => sendAction({ kind: "enroll", applicationId })}
          className={`${BUTTON_PRIMARY_CLS} min-h-[40px] px-3 py-1.5 text-xs`}
        >
          {busy ? "Enrolling..." : "Enroll Student"}
        </button>
      ) : null}

      {message ? <span className="text-xs font-medium text-indigo-700">{message}</span> : null}
    </div>
  );
}
