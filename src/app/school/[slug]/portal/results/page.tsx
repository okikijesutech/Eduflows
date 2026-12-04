import dynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { resolveTenantEntitlements } from "@/server/billing/entitlements";
import { getSchoolBranding, getStudentReportCard } from "@/server/db/results";
import { listLinkedStudentsForUser, listRosterOptions } from "@/server/db/roster";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const BrandingSettingsForm = dynamic(() =>
  import("./branding-form").then((mod) => ({ default: mod.BrandingSettingsForm })),
);
const ReportCardPicker = dynamic(() =>
  import("./results-client").then((mod) => ({ default: mod.ReportCardPicker })),
);
const ScoreAndPublishControls = dynamic(() =>
  import("./results-client").then((mod) => ({ default: mod.ScoreAndPublishControls })),
);

export default async function SchoolResultsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ termId?: string; studentId?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id);
  if (!session) redirect("/login");

  const isStaff = session.role === "admin" || session.role === "teacher";
  const [options, linkedStudents, branding] = await Promise.all([
    listRosterOptions(tenant.id),
    isStaff ? Promise.resolve(null) : listLinkedStudentsForUser(tenant.id, session.userId),
    session.role === "admin" ? getSchoolBranding(tenant.id) : Promise.resolve(null),
  ]);

  const pickerStudents = isStaff ? options.students : (linkedStudents ?? []);
  const enforcePublished = !isStaff;
  const report =
    query.termId && query.studentId
      ? await getStudentReportCard(tenant.id, {
          termId: query.termId,
          studentId: query.studentId,
          enforcePublished,
          allowedStudentIds: isStaff ? undefined : pickerStudents.map((s) => s.id),
        })
      : null;

  const entitlements = resolveTenantEntitlements(tenant);

  return (
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/results">
      <div className="print:hidden space-y-6 mb-6">
        <PageHeader
          title="Term Results"
          subtitle="Published academic grades and printable report cards."
        />

        {isStaff && !entitlements.resultsWrite ? (
          <Card className="border-amber-200 bg-amber-50/70">
            <p className="text-sm font-semibold text-amber-950">
              Recording or publishing new scores requires Pro or Enterprise (
              {entitlements.planLabel}
              ).
            </p>
            <p className="mt-1 text-xs text-amber-900">
              Previously published report cards remain accessible below.
            </p>
          </Card>
        ) : null}

        <Card>
          <ReportCardPicker
            terms={options.terms.map((t) => ({ id: t.id, name: t.name }))}
            students={pickerStudents.map((s) => ({
              id: s.id,
              label: `${s.firstName} ${s.lastName} (${s.admissionNo})`,
            }))}
            currentTermId={query.termId}
            currentStudentId={query.studentId}
          />
        </Card>

        {isStaff ? (
          <Card>
            <ScoreAndPublishControls
              role={session.role}
              terms={options.terms.map((t) => ({ id: t.id, name: t.name }))}
              classArms={options.classArms.map((a) => ({
                id: a.id,
                label: `${a.className} ${a.name}`,
              }))}
              subjects={options.subjects.map((s) => ({ id: s.id, name: s.name }))}
              students={options.students.map((s) => ({
                id: s.id,
                label: `${s.firstName} ${s.lastName} (${s.admissionNo})`,
                classArmId: s.classArmId,
              }))}
            />
          </Card>
        ) : null}

        {session.role === "admin" && branding ? (
          <Card>
            <BrandingSettingsForm initial={branding} />
          </Card>
        ) : null}
      </div>

      {!report ? (
        <EmptyState
          title="No report card selected"
          description="Select a published term and student above to view or print a report card."
        />
      ) : (
        <Card className="print:border-0 print:p-0 print:shadow-none">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              {report.school.logoDataUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={report.school.logoDataUrl}
                  alt={`${report.school.name} logo`}
                  width={56}
                  height={56}
                  className="h-14 w-14 rounded-lg object-contain"
                />
              ) : null}
              <div>
                <h2 className="text-lg font-bold text-slate-900">{report.school.name}</h2>
                {report.school.motto ? (
                  <p className="text-xs text-slate-600 italic">{report.school.motto}</p>
                ) : null}
                {report.school.address ? (
                  <p className="text-xs text-slate-500">{report.school.address}</p>
                ) : null}
              </div>
            </div>
            <Badge tone={report.published ? "emerald" : "amber"}>
              {report.published ? "Published" : "Draft"}
            </Badge>
          </header>

          <dl className="mt-4 grid gap-2 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-slate-500">Student</dt>
              <dd className="font-semibold text-slate-900">
                {report.student.fullName} ({report.student.admissionNo})
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Class</dt>
              <dd className="font-semibold text-slate-900">{report.className}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Term</dt>
              <dd className="font-semibold text-slate-900">{report.termName}</dd>
            </div>
          </dl>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-2 pr-3">Subject</th>
                  <th className="px-2 py-2 text-right">CA</th>
                  <th className="px-2 py-2 text-right">Exam</th>
                  <th className="px-2 py-2 text-right">Total</th>
                  <th className="px-2 py-2">Grade</th>
                  <th className="py-2 pl-2">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.scores.map((s) => (
                  <tr key={s.subjectCode}>
                    <td className="py-2 pr-3 font-medium text-slate-900">{s.subjectName}</td>
                    <td className="px-2 py-2 text-right text-slate-700">{s.caScore}</td>
                    <td className="px-2 py-2 text-right text-slate-700">{s.examScore}</td>
                    <td className="px-2 py-2 text-right font-semibold text-slate-900">
                      {s.totalScore}
                    </td>
                    <td className="px-2 py-2 font-semibold text-indigo-700">{s.grade}</td>
                    <td className="py-2 pl-2 text-slate-600">{s.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <footer className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4 text-sm">
            <div className="flex flex-wrap gap-4">
              <span>
                <strong>Total:</strong> {report.summary.grandTotal}
              </span>
              <span>
                <strong>Average:</strong> {report.summary.average}%
              </span>
              <span>
                <strong>Position:</strong> {report.summary.position ?? "-"} of{" "}
                {report.summary.classSize}
              </span>
            </div>
            {report.school.stampDataUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={report.school.stampDataUrl}
                alt={`${report.school.name} official stamp`}
                width={72}
                height={72}
                className="h-16 w-16 object-contain"
              />
            ) : null}
          </footer>
        </Card>
      )}
    </PortalShell>
  );
}
