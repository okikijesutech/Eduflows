import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireTenantSession } from "@/server/auth/context";
import { findActiveTenantBySlug } from "@/server/db/tenancy";
import { AttendanceSyncStatus } from "./attendance-client";

export default async function SchoolAttendancePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id, ["admin", "teacher"]);
  if (!session) redirect("/login");

  return (
    <main
      style={{ maxWidth: 680, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <p>
        <Link href="/portal">&larr; Back to Portal</Link>
      </p>
      <h1>{tenant.name} — Daily Attendance</h1>
      <p>Offline-tolerant attendance sync enabled for low-bandwidth networks.</p>
      <AttendanceSyncStatus />
    </main>
  );
}
