import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, BUTTON_PRIMARY_CLS, BUTTON_SECONDARY_CLS, Card } from "@/components/ui";
import { requireTenantSession } from "@/server/auth/context";
import { findActiveTenantBySlug, findPublicSchoolBranding } from "@/server/db/tenancy";
import { getRootDomain } from "@/server/tenancy/resolve";

export default async function SchoolLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);

  if (!tenant) {
    notFound();
  }

  const [branding, session] = await Promise.all([
    findPublicSchoolBranding(tenant.id),
    requireTenantSession(tenant.id),
  ]);

  const rootDomain = getRootDomain();
  const apexHref =
    process.env.NODE_ENV === "production" ? `https://${rootDomain}` : "http://localhost:3000";

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-12">
      <Card className="p-6 sm:p-8">
        <div className="flex items-start gap-4">
          {branding?.logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- tenant logo is a data URL stored in school_branding
            <img
              src={branding.logoDataUrl}
              alt={`${tenant.name} logo`}
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-contain"
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="indigo">School Portal</Badge>
              <span className="font-mono text-xs text-slate-500">{tenant.slug}</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {tenant.name}
            </h1>
            {branding?.motto ? (
              <p className="mt-1 text-sm font-medium text-indigo-700 italic">
                &ldquo;{branding.motto}&rdquo;
              </p>
            ) : null}
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-600">
          Official portal for school administrators, teachers, students, and parents.
        </p>

        {branding?.address ? (
          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <p>{branding.address}</p>
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {session ? (
            <Link href="/portal" className={`${BUTTON_PRIMARY_CLS} flex-1`}>
              Continue to Portal ({session.role})
            </Link>
          ) : (
            <Link href="/login" className={`${BUTTON_PRIMARY_CLS} flex-1`}>
              Sign in with Phone OTP
            </Link>
          )}
          <Link href="/apply" className={`${BUTTON_SECONDARY_CLS} flex-1`}>
            Apply for Admission
          </Link>
        </div>

        <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          Powered by{" "}
          <a href={apexHref} className="font-medium text-indigo-700 hover:underline">
            EduFlows
          </a>
        </p>
      </Card>
    </main>
  );
}
