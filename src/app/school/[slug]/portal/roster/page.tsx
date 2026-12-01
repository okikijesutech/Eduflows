import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireTenantSession } from "@/server/auth/context";
import { getRosterSummary } from "@/server/db/roster";
import { findActiveTenantBySlug } from "@/server/db/tenancy";
import { CsvUploadForm } from "./csv-upload-form";

export default async function SchoolRosterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) {
    notFound();
  }

  const session = await requireTenantSession(tenant.id, ["admin"]);
  if (!session) {
    redirect("/login");
  }

  const summary = await getRosterSummary(tenant.id);

  return (
    <main
      style={{ maxWidth: 680, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <p>
        <Link href="/portal">&larr; Back to Portal</Link>
      </p>
      <h1>{tenant.name} — Roster</h1>
      <ul>
        <li>Classes: {summary.classes}</li>
        <li>Staff: {summary.staff}</li>
        <li>Students: {summary.students}</li>
        <li>Guardian Links: {summary.guardians}</li>
      </ul>
      <p>
        Required CSV columns: <code>admission_no</code>, <code>first_name</code>,{" "}
        <code>last_name</code>, <code>guardian_name</code>, <code>guardian_phone</code>.
      </p>
      <CsvUploadForm />
    </main>
  );
}
