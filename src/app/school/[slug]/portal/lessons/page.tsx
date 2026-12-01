import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireTenantSession } from "@/server/auth/context";
import { listConfirmedSchemes, listLessonNotes } from "@/server/db/ai-lessons";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

export default async function SchoolLessonsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);
  if (!tenant) notFound();

  const session = await requireTenantSession(tenant.id, ["admin", "teacher"]);
  if (!session) redirect("/login");

  const [schemes, notes] = await Promise.all([
    listConfirmedSchemes("JSS 1"),
    listLessonNotes(tenant.id),
  ]);

  return (
    <main
      style={{ maxWidth: 720, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <p>
        <Link href="/portal">&larr; Back to Portal</Link>
      </p>
      <h1>{tenant.name} — Curriculum Lesson Notes</h1>
      <p>Confirmed JSS 1 Schemes available: {schemes.length}</p>
      {notes.length === 0 ? (
        <p>No lesson notes generated yet.</p>
      ) : (
        <ul>
          {notes.map((n) => (
            <li key={n.id} style={{ marginBottom: "0.75rem" }}>
              <strong>{n.title}</strong> — Status: <code>{n.status}</code>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
