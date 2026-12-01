import { notFound } from "next/navigation";
import { findActiveTenantBySlug } from "@/server/db/tenancy";
import { LoginForm } from "./login-form";

export default async function SchoolLoginPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);

  if (!tenant) {
    notFound();
  }

  return <LoginForm schoolName={tenant.name} />;
}
