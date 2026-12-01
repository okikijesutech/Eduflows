import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireTenantSession } from "@/server/auth/context";
import { getFeeSummary } from "@/server/db/fees";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

function formatNaira(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2 })}`;
}

export default async function SchoolFeesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id, ["admin"]);
  if (!session) redirect("/login");

  const summary = await getFeeSummary(tenant.id);

  return (
    <main
      style={{ maxWidth: 680, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <p>
        <Link href="/portal">&larr; Back to Portal</Link>
      </p>
      <h1>{tenant.name} — Fees &amp; Collection</h1>
      <ul>
        <li>Total Invoices: {summary.invoiceCount}</li>
        <li>Expected: {formatNaira(summary.expectedKobo)}</li>
        <li>Collected: {formatNaira(summary.collectedKobo)}</li>
        <li>Outstanding Arrears: {formatNaira(summary.arrearsKobo)}</li>
      </ul>
    </main>
  );
}
