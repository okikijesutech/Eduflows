import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { resolveTenantEntitlements } from "@/server/billing/entitlements";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

export default async function SchoolPortalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id);
  if (!session) redirect("/login");

  const entitlements = resolveTenantEntitlements(tenant);

  const cards = [
    ...(session.role === "admin"
      ? [
          {
            href: "/portal/roster",
            title: "School Roster",
            desc: "Manage classes, staff, students, and bulk CSV imports.",
          },
          {
            href: "/portal/fees",
            title: "Fees & Collection",
            desc: "Track termly invoices, Paystack settlements, and arrears.",
          },
          {
            href: "/portal/admissions",
            title: "Admissions Intake",
            desc: "Review applicants and enroll with auto admission numbers.",
          },
        ]
      : []),
    ...(session.role === "admin" || session.role === "teacher"
      ? [
          {
            href: "/portal/attendance",
            title: "Daily Attendance",
            desc: "Mark attendance offline-tolerantly with automatic parent alerts.",
          },
          {
            href: "/portal/lessons",
            title: "AI Lesson Notes",
            desc: "Generate curriculum-grounded notes for JSS 1 Basic Science & Math.",
          },
        ]
      : []),
    {
      href: "/portal/results",
      title: "Term Results",
      desc: "View published grades and printable school-branded report cards.",
    },
    {
      href: "/portal/announcements",
      title: "Announcements",
      desc: "Read school-wide notices for staff, parents, and students.",
    },
  ];

  return (
    <PortalShell schoolName={tenant.name} role={session.role} activePath="/portal">
      <PageHeader
        title={`${tenant.name} Portal`}
        subtitle="Select a module below or use the navigation bar."
        action={
          <Badge tone={entitlements.inGracePeriod ? "amber" : "slate"}>
            {entitlements.planLabel}
          </Badge>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
          >
            <Card className="h-full transition-colors group-hover:border-indigo-300 group-hover:bg-indigo-50/30">
              <h2 className="text-base font-semibold text-slate-900 group-hover:text-indigo-700">
                {card.title}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">{card.desc}</p>
            </Card>
          </Link>
        ))}
      </div>
    </PortalShell>
  );
}
