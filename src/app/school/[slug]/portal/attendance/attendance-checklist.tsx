"use client";

import { useState, type FormEvent } from "react";
import { BUTTON_PRIMARY_CLS, INPUT_CLS } from "@/components/ui";
import type { AttendanceStatus } from "@/server/db";

const QUEUE_STORAGE_KEY = "eduflows_attendance_queue";

export function AttendanceChecklist({
  classArms,
  students,
}: {
  classArms: { id: string; label: string }[];
  students: {
    id: string;
    admissionNo: string;
    fullName: string;
    classArmId: string | null;
  }[];
}) {
  const [selectedArmId, setSelectedArmId] = useState(classArms[0]?.id ?? "");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notifyParents, setNotifyParents] = useState(true);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const armStudents = students.filter((s) => s.classArmId === selectedArmId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedArmId || armStudents.length === 0) return;

    const payload = {
      classArmId: selectedArmId,
      attendanceDate: date,
      clientMutationId: `att-${selectedArmId}-${date}-${crypto.randomUUID().slice(0, 8)}`,
      notifyParents,
      entries: armStudents.map((s) => ({
        studentId: s.id,
        status: statuses[s.id] ?? "present",
      })),
    };

    setBusy(true);
    setMessage(null);
    try {
      if (!navigator.onLine) {
        const existing = JSON.parse(localStorage.getItem(QUEUE_STORAGE_KEY) || "[]") as unknown[];
        localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify([...existing, payload]));
        setMessage("Offline: attendance queued locally and will sync when back online.");
        return;
      }

      const res = await fetch("/api/school/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as {
        ok: boolean;
        data?: { savedCount: number; queuedAlerts: number };
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setMessage(body.error?.message ?? "Failed to save attendance.");
        return;
      }
      setMessage(
        `Saved ${body.data?.savedCount ?? 0} records (${body.data?.queuedAlerts ?? 0} parent alerts queued).`,
      );
    } catch {
      const existing = JSON.parse(localStorage.getItem(QUEUE_STORAGE_KEY) || "[]") as unknown[];
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify([...existing, payload]));
      setMessage("Network error: queued locally for automatic sync.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="att-arm" className="block text-sm font-medium text-slate-800">
            Class Arm
          </label>
          <select
            id="att-arm"
            value={selectedArmId}
            onChange={(e) => setSelectedArmId(e.target.value)}
            className={INPUT_CLS}
          >
            {classArms.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="att-date" className="block text-sm font-medium text-slate-800">
            Date
          </label>
          <input
            id="att-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className={INPUT_CLS}
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={notifyParents}
          onChange={(e) => setNotifyParents(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300"
        />
        Send SMS/WhatsApp alert to parents of absent students
      </label>

      {armStudents.length === 0 ? (
        <p className="text-sm text-slate-600">No students assigned to this class arm yet.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {armStudents.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div>
                <p className="text-sm font-medium text-slate-900">{s.fullName}</p>
                <p className="text-xs text-slate-500">{s.admissionNo}</p>
              </div>
              <select
                aria-label={`Attendance for ${s.fullName}`}
                value={statuses[s.id] ?? "present"}
                onChange={(e) =>
                  setStatuses((prev) => ({
                    ...prev,
                    [s.id]: e.target.value as AttendanceStatus,
                  }))
                }
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
              >
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="late">Late</option>
                <option value="excused">Excused</option>
              </select>
            </li>
          ))}
        </ul>
      )}

      <button
        type="submit"
        disabled={busy || armStudents.length === 0}
        className={BUTTON_PRIMARY_CLS}
      >
        {busy ? "Saving..." : "Submit Attendance"}
      </button>

      {message ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}
    </form>
  );
}
