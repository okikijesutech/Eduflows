"use client";

import { useEffect, useState } from "react";

const QUEUE_STORAGE_KEY = "eduflows_attendance_queue";

export interface QueuedAttendancePayload {
  classArmId: string;
  attendanceDate: string;
  clientMutationId: string;
  notifyParents: boolean;
  entries: { studentId: string; status: "present" | "absent" | "late" | "excused" }[];
}

export function AttendanceSyncStatus() {
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    async function flushQueue() {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      if (!raw) return;

      const items = JSON.parse(raw) as QueuedAttendancePayload[];
      setQueuedCount(items.length);
      if (items.length === 0 || !navigator.onLine) return;

      const remaining: QueuedAttendancePayload[] = [];
      for (const item of items) {
        try {
          const res = await fetch("/api/school/attendance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item),
          });
          if (!res.ok) remaining.push(item);
        } catch {
          remaining.push(item);
        }
      }

      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(remaining));
      setQueuedCount(remaining.length);
      if (remaining.length === 0) {
        setSyncMessage("Offline attendance queue synced.");
      }
    }

    void flushQueue();
    window.addEventListener("online", flushQueue);
    return () => window.removeEventListener("online", flushQueue);
  }, []);

  return (
    <div style={{ margin: "1rem 0", padding: "0.75rem", border: "1px solid #ddd" }}>
      <p>Pending offline attendance batches: {queuedCount}</p>
      {syncMessage ? <p role="status">{syncMessage}</p> : null}
    </div>
  );
}
