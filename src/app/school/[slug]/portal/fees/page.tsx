import dynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Card, PageHeader } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { getFeeSummary } from "@/server/db/fees";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const ManualPaymentForm = dynamic(() =>
  import("./fees-actions").then((mod) => ({ default: mod.ManualPaymentForm })),
);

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
        subtitle="Termly NGN billing, Paystack/Monnify settlements, and arrears."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

      <Card>
        <h2 className="mb-3 text-base font-semibold text-slate-900">
          Record Offline Bank Transfer / Cash Payment
        </h2>
        <ManualPaymentForm />
      </Card>
    </PortalShell>
  );
}
