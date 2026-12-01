import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Badge, Card, EmptyState, PageHeader, type BadgeTone } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import type { ApplicationStatus } from "@/server/db";
import { listApplications } from "@/server/db/admissions";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const STATUS_TONE: Record<ApplicationStatus, BadgeTone> = {
  pending: "amber",
  shortlisted: "indigo",
  admitted: "emerald",
  enrolled: "emerald",
  rejected: "rose",
};

export default async function SchoolAdmissionsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id, ["admin"]);
  if (!session) redirect("/login");

  const apps = await listApplications(tenant.id);

  return (
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/admissions">
      <PageHeader
        title="Admissions Intake"
        subtitle="Review applicants and enroll admitted students."
      />

      {apps.length === 0 ? (
        <EmptyState
          title="No applications yet"
          description="Prospective parents can apply via your school's public /apply link."
        />
      ) : (
        <div className="space-y-3">
          {apps.map((app) => (
            <Card key={app.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {app.firstName} {app.lastName}
                </p>
                <p className="text-xs text-slate-600">
                  Target: {app.targetClassName} &middot; Guardian: {app.guardianName} (
                  {app.guardianPhone})
                </p>
              </div>
              <Badge tone={STATUS_TONE[app.status]}>{app.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
