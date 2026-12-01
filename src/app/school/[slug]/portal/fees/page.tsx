import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Card, PageHeader } from "@/components/ui";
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
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/fees">
      <PageHeader
        title="Fees & Collection"
        subtitle="Termly NGN billing, Paystack settlements, and arrears."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Invoices</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{summary.invoiceCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Expected</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatNaira(summary.expectedKobo)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-emerald-700">Collected</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">
            {formatNaira(summary.collectedKobo)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-rose-700">Outstanding Arrears</p>
          <p className="mt-1 text-xl font-bold text-rose-700">{formatNaira(summary.arrearsKobo)}</p>
        </Card>
      </div>
    </PortalShell>
  );
}
