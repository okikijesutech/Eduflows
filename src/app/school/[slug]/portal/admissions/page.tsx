import dynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Badge, Card, EmptyState, PageHeader, type BadgeTone } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import type { ApplicationStatus } from "@/server/db";
import { listApplications } from "@/server/db/admissions";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const AdmissionsRowActions = dynamic(() =>
  import("./admissions-actions").then((mod) => ({ default: mod.AdmissionsRowActions })),
);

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
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {app.firstName} {app.lastName}
                  </p>
                  <Badge tone={STATUS_TONE[app.status]}>{app.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Target: {app.targetClassName} &middot; Guardian: {app.guardianName} (
                  {app.guardianPhone})
                </p>
              </div>
              <AdmissionsRowActions applicationId={app.id} status={app.status} />
            </Card>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
