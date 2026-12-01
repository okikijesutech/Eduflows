import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireTenantSession } from "@/server/auth/context";
import { getStudentReportCard } from "@/server/db/results";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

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

  const enforcePublished = session.role === "student" || session.role === "parent";
  const report =
    query.termId && query.studentId
      ? await getStudentReportCard(tenant.id, {
          termId: query.termId,
          studentId: query.studentId,
          enforcePublished,
        })
      : null;

  return (
    <main
      style={{ maxWidth: 760, margin: "2rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <p>
        <Link href="/portal">&larr; Back to Portal</Link>
      </p>
      <h1>{tenant.name} — Term Results</h1>
      {!report ? (
        <p>Select a published term and student to view a printable report card.</p>
      ) : (
        <section style={{ border: "1px solid #ccc", padding: "1.5rem", marginTop: "1rem" }}>
          <header style={{ borderBottom: "1px solid #ddd", paddingBottom: "1rem" }}>
            <h2>{report.school.name}</h2>
            {report.school.motto ? <p>{report.school.motto}</p> : null}
            {report.school.address ? <p>{report.school.address}</p> : null}
            <p>
              <strong>Student:</strong> {report.student.fullName} ({report.student.admissionNo})
              {" | "}
              <strong>Class:</strong> {report.className} {" | "}
              <strong>Term:</strong> {report.termName}
            </p>
          </header>

          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "1rem" }}>
            <thead>
              <tr>
                <th align="left">Subject</th>
                <th align="right">CA</th>
                <th align="right">Exam</th>
                <th align="right">Total</th>
                <th align="left">Grade</th>
                <th align="left">Remark</th>
              </tr>
            </thead>
            <tbody>
              {report.scores.map((s) => (
                <tr key={s.subjectCode}>
                  <td>{s.subjectName}</td>
                  <td align="right">{s.caScore}</td>
                  <td align="right">{s.examScore}</td>
                  <td align="right">{s.totalScore}</td>
                  <td>{s.grade}</td>
                  <td>{s.remark}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <footer style={{ marginTop: "1.5rem" }}>
            <p>
              <strong>Total:</strong> {report.summary.grandTotal} | <strong>Average:</strong>{" "}
              {report.summary.average}% | <strong>Position:</strong>{" "}
              {report.summary.position ?? "-"} of {report.summary.classSize}
            </p>
          </footer>
        </section>
      )}
    </main>
  );
}
