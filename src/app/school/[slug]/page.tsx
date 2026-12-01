import Link from "next/link";
import { notFound } from "next/navigation";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

export default async function SchoolLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);

  if (!tenant) {
    notFound();
  }

  return (
    <main
      style={{ maxWidth: 640, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <h1>{tenant.name}</h1>
      <p>Official EduFlows portal for {tenant.name}.</p>
      <p>
        <Link href="/login">Sign in with Phone OTP</Link>
      </p>
      <p>
        <Link href="/apply">Apply for Admission</Link>
      </p>
    </main>
  );
}
