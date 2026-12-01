import { PgBoss } from "pg-boss";
import {
  fetchPendingOutboxBatch,
  markOutboxDispatched,
  markOutboxFailed,
} from "@/server/db/daily-ops";
import { dispatchNotification, formatAbsentAlertMessage } from "@/server/notifications/dispatch";

const OUTBOX_QUEUE = "drain-outbox";

async function drainPendingOutbox(): Promise<void> {
  const events = await fetchPendingOutboxBatch(50);
  for (const event of events) {
    try {
      if (event.eventType === "attendance.absent_alert") {
        const { to, body } = formatAbsentAlertMessage(event.payload);
        if (!to) {
          throw new Error("Missing guardianPhone in outbox payload.");
        }
        await dispatchNotification({ to, body, channel: "sms" });
      }
      await markOutboxDispatched(event.tenantId, event.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown dispatch error";
      console.error(`Outbox event ${event.id} failed:`, message);
      await markOutboxFailed(event.tenantId, event.id, message);
    }
  }
}

async function startWorker(): Promise<void> {
  const connectionString = process.env.BOSS_DATABASE_URL || process.env.DIRECT_DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing BOSS_DATABASE_URL or DIRECT_DATABASE_URL for pg-boss worker.");
  }

  const boss = new PgBoss({ connectionString });
  boss.on("error", (err) => {
    console.error("pg-boss error:", err);
  });

  await boss.start();
  await boss.createQueue(OUTBOX_QUEUE);
  await boss.schedule(OUTBOX_QUEUE, "* * * * *"); // every minute fallback + immediate triggers

  await boss.work(OUTBOX_QUEUE, async () => {
    await drainPendingOutbox();
  });

  console.log("EduFlows pg-boss worker started.");
}

const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("src/worker/index.ts");

if (isDirectExecution) {
  startWorker().catch((error) => {
    console.error("Worker startup failed:", error);
    process.exit(1);
  });
}
