import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireTenantSession } from "@/server/auth/context";
import { findActiveTenantBySlug } from "@/server/db/tenancy";

export default async function SchoolPortalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await findActiveTenantBySlug(slug);

  if (!tenant) {
    notFound();
  }

  const session = await requireTenantSession(tenant.id);
  if (!session) {
    redirect("/login");
  }

  return (
    <main
      style={{ maxWidth: 640, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <h1>{tenant.name} Portal</h1>
      <p>Signed in as {session.role}.</p>
      <p>Tier: {tenant.tier}</p>
      {session.role === "admin" ? (
        <p>
          <Link href="/portal/roster">Manage School Roster &amp; CSV Import</Link>
        </p>
      ) : null}
      {session.role === "admin" ? (
        <p>
          <Link href="/portal/fees">Fees &amp; Collection</Link>
        </p>
      ) : null}
      {session.role === "admin" ? (
        <p>
          <Link href="/portal/admissions">Admissions Intake</Link>
        </p>
      ) : null}
      {session.role === "admin" || session.role === "teacher" ? (
        <p>
          <Link href="/portal/attendance">Daily Attendance</Link>
        </p>
      ) : null}
      {session.role === "admin" || session.role === "teacher" ? (
        <p>
          <Link href="/portal/lessons">Curriculum Lesson Notes (AI)</Link>
        </p>
      ) : null}
      <p>
        <Link href="/portal/announcements">School Announcements</Link>
      </p>
      <p>
        <Link href="/portal/results">Term Results &amp; Report Cards</Link>
      </p>
    </main>
  );
}
