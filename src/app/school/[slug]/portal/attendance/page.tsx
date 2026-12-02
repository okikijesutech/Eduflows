import dynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Card, PageHeader } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { listRosterOptions } from "@/server/db/roster";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const AttendanceSyncStatus = dynamic(() =>
  import("./attendance-client").then((mod) => ({ default: mod.AttendanceSyncStatus })),
);
const AttendanceChecklist = dynamic(() =>
  import("./attendance-checklist").then((mod) => ({ default: mod.AttendanceChecklist })),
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

  const options = await listRosterOptions(tenant.id);

  return (
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/attendance">
      <PageHeader
        title="Daily Attendance"
        subtitle="Offline-tolerant attendance marking with automatic parent alerts."
      />
      <div className="space-y-6">
        <AttendanceSyncStatus />
        <Card>
          <AttendanceChecklist
            classArms={options.classArms.map((a) => ({
              id: a.id,
              label: `${a.className} ${a.name}`,
            }))}
            students={options.students.map((s) => ({
              id: s.id,
              admissionNo: s.admissionNo,
              fullName: `${s.firstName} ${s.lastName}`,
              classArmId: s.classArmId,
            }))}
          />
        </Card>
      </div>
    </PortalShell>
  );
}
