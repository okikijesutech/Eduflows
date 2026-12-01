import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Badge, Card, EmptyState, PageHeader, type BadgeTone } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import type { LessonNoteStatus } from "@/server/db";
import { listConfirmedSchemes, listLessonNotes } from "@/server/db/ai-lessons";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const NOTE_TONE: Record<LessonNoteStatus, BadgeTone> = {
  draft: "slate",
  submitted: "amber",
  approved: "emerald",
  revision_requested: "rose",
};

export default async function SchoolLessonsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id, ["admin", "teacher"]);
  if (!session) redirect("/login");

  const [schemes, notes] = await Promise.all([
    listConfirmedSchemes("JSS 1"),
    listLessonNotes(tenant.id),
  ]);

  return (
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/lessons">
      <PageHeader
        title="Curriculum Lesson Notes"
        subtitle={`Grounded in ${schemes.length} confirmed JSS 1 schemes of work (BECE/NERDC aligned).`}
      />

      {notes.length === 0 ? (
        <EmptyState
          title="No lesson notes generated yet"
          description="Generate curriculum-grounded notes for JSS 1 Basic Science & Mathematics."
        />
      ) : (
        <div className="space-y-3">
          {notes.map((n) => (
            <Card key={n.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                {n.reviewComment ? (
                  <p className="mt-1 text-xs text-slate-600">Review note: {n.reviewComment}</p>
                ) : null}
              </div>
              <Badge tone={NOTE_TONE[n.status]}>{n.status.replace("_", " ")}</Badge>
            </Card>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
