import dynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Badge, Card, EmptyState, PageHeader, type BadgeTone } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { resolveTenantEntitlements } from "@/server/billing/entitlements";
import type { LessonNoteStatus } from "@/server/db";
import { listConfirmedSchemes, listLessonNotes } from "@/server/db/ai-lessons";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const LessonGeneratorForm = dynamic(() =>
  import("./lessons-client").then((mod) => ({ default: mod.LessonGeneratorForm })),
);
const LessonNoteActions = dynamic(() =>
  import("./lessons-client").then((mod) => ({ default: mod.LessonNoteActions })),
);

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

  const entitlements = resolveTenantEntitlements(tenant);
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

      {!entitlements.aiLessons ? (
        <Card className="mb-6 border-amber-200 bg-amber-50/70">
          <p className="text-sm font-semibold text-amber-950">
            AI Lesson Notes require an active Pro or Enterprise plan ({entitlements.planLabel}).
          </p>
          <p className="mt-1 text-xs text-amber-900">
            Existing lesson notes remain readable below. Contact EduFlows support to upgrade.
          </p>
        </Card>
      ) : null}

      <Card className="mb-6">
        <h2 className="mb-3 text-base font-semibold text-slate-900">Generate Draft</h2>
        <LessonGeneratorForm
          schemes={schemes.map((s) => ({
            id: s.id,
            subject: s.subject,
            topic: s.topic,
            weekNumber: s.weekNumber,
          }))}
        />
      </Card>

      {notes.length === 0 ? (
        <EmptyState
          title="No lesson notes generated yet"
          description="Select a confirmed JSS 1 scheme above to generate your first lesson note."
        />
      ) : (
        <div className="space-y-3">
          {notes.map((n) => (
            <Card key={n.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                  {n.reviewComment ? (
                    <p className="mt-1 text-xs text-slate-600">Review note: {n.reviewComment}</p>
                  ) : null}
                </div>
                <Badge tone={NOTE_TONE[n.status]}>{n.status.replace("_", " ")}</Badge>
              </div>
              <LessonNoteActions
                lessonNoteId={n.id}
                status={n.status}
                editedContent={n.editedContent}
                role={session.role}
              />
            </Card>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
