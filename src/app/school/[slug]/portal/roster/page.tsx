import dynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Card, PageHeader } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { getRosterSummary, listRosterOptions } from "@/server/db/roster";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const CsvUploadForm = dynamic(() =>
  import("./csv-upload-form").then((mod) => ({ default: mod.CsvUploadForm })),
);
const RosterSetupForm = dynamic(() =>
  import("./setup-form").then((mod) => ({ default: mod.RosterSetupForm })),
);

export default async function SchoolRosterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id, ["admin"]);
  if (!session) redirect("/login");

  const [summary, options] = await Promise.all([
    getRosterSummary(tenant.id),
    listRosterOptions(tenant.id),
  ]);

  const stats = [
    { label: "Classes", value: summary.classes },
    { label: "Staff", value: summary.staff },
    { label: "Students", value: summary.students },
    { label: "Guardians", value: summary.guardians },
  ];

  return (
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/roster">
      <PageHeader title="School Roster" subtitle="Manage classes, staff, and student records." />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-xs font-medium text-slate-500">{s.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{s.value}</p>
          </Card>
        ))}
      </div>

      <div className="space-y-6">
        <Card>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Academic Structure &amp; Staff Setup
          </h2>
          <RosterSetupForm sessions={options.sessions.map((s) => ({ id: s.id, name: s.name }))} />
        </Card>

        <Card>
          <h2 className="text-base font-semibold text-slate-900">Bulk CSV Import</h2>
          <p className="mt-1 text-sm text-slate-600">
            Required columns: <code className="rounded bg-slate-100 px-1">admission_no</code>,{" "}
            <code className="rounded bg-slate-100 px-1">first_name</code>,{" "}
            <code className="rounded bg-slate-100 px-1">last_name</code>,{" "}
            <code className="rounded bg-slate-100 px-1">guardian_name</code>,{" "}
            <code className="rounded bg-slate-100 px-1">guardian_phone</code>. Parents receive
            portal login access automatically.
          </p>
          <CsvUploadForm />
        </Card>
      </div>
    </PortalShell>
  );
}
