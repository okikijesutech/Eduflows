import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireTenantSession } from "@/server/auth/context";
import { listApplications } from "@/server/db/admissions";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

export default async function SchoolAdmissionsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id, ["admin"]);
  if (!session) redirect("/login");

  const apps = await listApplications(tenant.id);

  return (
    <main
      style={{ maxWidth: 720, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <p>
        <Link href="/portal">&larr; Back to Portal</Link>
      </p>
      <h1>{tenant.name} — Admissions</h1>
      {apps.length === 0 ? (
        <p>No applications yet.</p>
      ) : (
        <ul>
          {apps.map((app) => (
            <li key={app.id} style={{ marginBottom: "0.75rem" }}>
              <strong>
                {app.firstName} {app.lastName}
              </strong>{" "}
              ({app.targetClassName}) — Status: <code>{app.status}</code>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
