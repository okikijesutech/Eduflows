import dynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { listAnnouncements } from "@/server/db/daily-ops";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const AnnouncementForm = dynamic(() =>
  import("./announcement-form").then((mod) => ({ default: mod.AnnouncementForm })),
);

export default async function SchoolAnnouncementsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id);
  if (!session) redirect("/login");

  const items = await listAnnouncements(tenant.id);

  return (
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/announcements">
      <PageHeader title="Announcements" subtitle="School-wide notices and updates." />

      {session.role === "admin" ? (
        <Card className="mb-6">
          <h2 className="mb-3 text-base font-semibold text-slate-900">New Announcement</h2>
          <AnnouncementForm />
        </Card>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          title="No announcements yet"
          description="Published notices from school administrators will appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">{item.title}</h2>
                <Badge tone="indigo">{item.audience}</Badge>
              </div>
              <p className="mt-2 text-sm whitespace-pre-line text-slate-700">{item.body}</p>
            </Card>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
