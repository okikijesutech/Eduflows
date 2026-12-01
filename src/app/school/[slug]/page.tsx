import Link from "next/link";
import { notFound } from "next/navigation";
import { BUTTON_PRIMARY_CLS, BUTTON_SECONDARY_CLS, Card } from "@/components/ui";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

export default async function SchoolLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);

  if (!tenant) {
    notFound();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-12">
      <Card className="p-6 sm:p-8">
        <p className="text-xs font-semibold tracking-wider text-indigo-700 uppercase">
          School Portal
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {tenant.name}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Official portal for school administrators, teachers, students, and parents.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link href="/login" className={`${BUTTON_PRIMARY_CLS} flex-1`}>
            Sign in with Phone OTP
          </Link>
          <Link href="/apply" className={`${BUTTON_SECONDARY_CLS} flex-1`}>
            Apply for Admission
          </Link>
        </div>
      </Card>
    </main>
  );
}
