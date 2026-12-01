import Link from "next/link";
import { notFound } from "next/navigation";
import { findActiveTenantBySlug } from "@/server/db/tenancy";
import { ApplyForm } from "./apply-form";

export default async function SchoolApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  return (
    <main
      style={{ maxWidth: 560, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <p>
        <Link href="/">&larr; Back to {tenant.name}</Link>
      </p>
      <h1>Apply to {tenant.name}</h1>
      <ApplyForm schoolName={tenant.name} />
    </main>
  );
}
