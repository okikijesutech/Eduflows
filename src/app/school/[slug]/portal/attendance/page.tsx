import dynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Card, PageHeader } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const AttendanceSyncStatus = dynamic(() =>
  import("./attendance-client").then((mod) => ({ default: mod.AttendanceSyncStatus })),
);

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
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/attendance">
      <PageHeader
        title="Daily Attendance"
        subtitle="Offline-tolerant attendance marking with automatic parent alerts."
      />
      <Card className="space-y-4">
        <p className="text-sm text-slate-600">
          Submissions made while offline are queued safely on your device and synced automatically
          when your connection returns.
        </p>
        <AttendanceSyncStatus />
      </Card>
    </PortalShell>
  );
}
