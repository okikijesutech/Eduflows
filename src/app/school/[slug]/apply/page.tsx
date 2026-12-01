import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui";
import { findActiveTenantBySlug } from "@/server/db/tenancy";
import { ApplyForm } from "./apply-form";

export default async function SchoolApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <p className="mb-4 text-sm">
        <Link href="/" className="font-medium text-indigo-700 hover:underline">
          &larr; Back to {tenant.name}
        </Link>
      </p>
      <Card className="p-6">
        <h1 className="text-xl font-bold text-slate-900">Apply to {tenant.name}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Complete this short form to submit an admission inquiry.
        </p>
        <ApplyForm schoolName={tenant.name} />
      </Card>
    </main>
  );
}
