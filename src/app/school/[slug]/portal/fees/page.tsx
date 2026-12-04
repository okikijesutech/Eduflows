import dynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { resolveTenantEntitlements } from "@/server/billing/entitlements";
import { getFeeSummary, getParentInvoicesAndAccounts } from "@/server/db/fees";
import { listRosterOptions } from "@/server/db/roster";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

const FeeStructureAndInvoiceForm = dynamic(() =>
  import("./fees-actions").then((mod) => ({ default: mod.FeeStructureAndInvoiceForm })),
);
const ManualPaymentForm = dynamic(() =>
  import("./fees-actions").then((mod) => ({ default: mod.ManualPaymentForm })),
);
const PaystackPayButton = dynamic(() =>
  import("./fees-actions").then((mod) => ({ default: mod.PaystackPayButton })),
);
const ReserveVirtualAccountForm = dynamic(() =>
  import("./fees-actions").then((mod) => ({ default: mod.ReserveVirtualAccountForm })),
);

function formatNaira(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2 })}`;
}

export default async function SchoolFeesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id, ["admin", "parent", "student"]);
  if (!session) redirect("/login");

  if (session.role !== "admin") {
    const children = await getParentInvoicesAndAccounts(tenant.id, session.userId);
    const paystackEnabled = Boolean(process.env.PAYSTACK_SECRET_KEY);
    return (
      <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/fees">
        <PageHeader title="Fees & Payments" subtitle="View term invoices and transfer accounts." />
        {children.length === 0 ? (
          <EmptyState
            title="No linked student invoices"
            description="Once the school links your phone number to your child and generates invoices, they will appear here."
          />
        ) : (
          <div className="space-y-4">
            {children.map((child) => (
              <Card key={child.studentId} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    {child.fullName} ({child.admissionNo})
                  </h2>
                </div>
                {child.virtualAccount ? (
                  <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
                    <strong>Pay via Bank Transfer ({child.virtualAccount.bankName}):</strong>{" "}
                    {child.virtualAccount.accountNumber} — {child.virtualAccount.accountName}
                  </p>
                ) : null}
                {child.invoices.length === 0 ? (
                  <p className="text-sm text-slate-600">No invoices generated yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {child.invoices.map((inv) => (
                      <li
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2"
                      >
                        <span>
                          Total: <strong>{formatNaira(inv.totalKobo)}</strong> &middot; Paid:{" "}
                          {formatNaira(inv.paidKobo)}
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge
                            tone={
                              inv.status === "paid"
                                ? "emerald"
                                : inv.status === "partial"
                                  ? "amber"
                                  : "rose"
                            }
                          >
                            {inv.status}
                          </Badge>
                          {paystackEnabled && inv.status !== "paid" ? (
                            <PaystackPayButton invoiceId={inv.id} />
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}
          </div>
        )}
      </PortalShell>
    );
  }

  const [summary, options] = await Promise.all([
    getFeeSummary(tenant.id),
    listRosterOptions(tenant.id),
  ]);
  const entitlements = resolveTenantEntitlements(tenant);

  return (
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal/fees">
      <PageHeader
        title="Fees & Collection"
        subtitle="Termly NGN billing, Paystack/Monnify settlements, and arrears."
      />

      {!entitlements.feesWrite ? (
        <Card className="mb-6 border-amber-200 bg-amber-50/70">
          <p className="text-sm font-semibold text-amber-950">
            Creating fee structures, invoices, and payments requires Pro or Enterprise (
            {entitlements.planLabel}).
          </p>
          <p className="mt-1 text-xs text-amber-900">
            Existing fee ledgers and payment records remain readable below.
          </p>
        </Card>
      ) : null}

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

      <div className="space-y-6">
        <Card>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Fee Structures &amp; Class Invoices
          </h2>
          <FeeStructureAndInvoiceForm
            terms={options.terms.map((t) => ({ id: t.id, name: t.name }))}
            classes={options.classes.map((c) => ({ id: c.id, name: c.name }))}
          />
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Reserve Monnify Virtual Account
          </h2>
          <ReserveVirtualAccountForm
            students={options.students.map((s) => ({
              id: s.id,
              label: `${s.firstName} ${s.lastName} (${s.admissionNo})`,
              name: `${s.firstName} ${s.lastName}`,
            }))}
          />
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Record Offline Bank Transfer / Cash Payment
          </h2>
          <ManualPaymentForm />
        </Card>
      </div>
    </PortalShell>
  );
}
