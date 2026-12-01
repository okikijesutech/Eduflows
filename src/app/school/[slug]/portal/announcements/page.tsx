import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireTenantSession } from "@/server/auth/context";
import { listAnnouncements } from "@/server/db/daily-ops";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

export default async function SchoolAnnouncementsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id);
  if (!session) redirect("/login");

  const items = await listAnnouncements(tenant.id);

  return (
    <main
      style={{ maxWidth: 680, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <p>
        <Link href="/portal">&larr; Back to Portal</Link>
      </p>
      <h1>{tenant.name} — Announcements</h1>
      {items.length === 0 ? (
        <p>No announcements yet.</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.id} style={{ marginBottom: "1rem" }}>
              <strong>{item.title}</strong> ({item.audience})<p>{item.body}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
