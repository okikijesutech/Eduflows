import Link from "next/link";
import { hasSuperadminSessionCookie } from "@/server/admin/superadmin-auth";
import { listPilotApplications } from "@/server/db/pilot";
import { AdminConsole, type AdminPilotItem } from "./admin-console";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const authenticated = await hasSuperadminSessionCookie();
  const initialApplications: AdminPilotItem[] = authenticated
    ? (await listPilotApplications()).map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
      }))
    : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <span className="text-lg font-bold tracking-tight text-slate-900">EduFlows Admin</span>
          <Link href="/" className="text-sm font-medium text-indigo-700 hover:underline">
            Back to Landing
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10">
        <AdminConsole
          initialAuthenticated={authenticated}
          initialApplications={initialApplications}
        />
      </main>
    </div>
  );
}
