"use client";

import { useState, type FormEvent } from "react";
import { Badge, BUTTON_PRIMARY_CLS, BUTTON_SECONDARY_CLS, Card, INPUT_CLS } from "@/components/ui";

export interface AdminPilotItem {
  id: string;
  schoolName: string;
  cityState: string;
  desiredSlug: string;
  estimatedStudents: number;
  requestedTier: "free" | "pro" | "enterprise";
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  status: "pending" | "approved" | "rejected" | "provisioned";
  provisionedTenantId: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export function AdminConsole({
  initialAuthenticated,
  initialApplications,
}: {
  initialAuthenticated: boolean;
  initialApplications: AdminPilotItem[];
}) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [applications, setApplications] = useState<AdminPilotItem[]>(initialApplications);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    text: string;
    isError: boolean;
    loginUrl?: string;
  } | null>(null);

  async function refreshApplications() {
    const res = await fetch("/api/admin/pilot");
    if (!res.ok) return;
    const body = (await res.json()) as { ok?: boolean; data?: { applications?: AdminPilotItem[] } };
    if (body?.ok && Array.isArray(body.data?.applications)) {
      setApplications(body.data.applications);
    }
  }

  async function handleUnlock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const apiKey = String(new FormData(e.currentTarget).get("apiKey") ?? "");
    const res = await fetch("/api/admin/pilot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", apiKey }),
    });
    if (!res.ok) {
      setBanner({ text: "Invalid SUPERADMIN_API_KEY.", isError: true });
      return;
    }
    setBanner(null);
    setAuthenticated(true);
    await refreshApplications();
  }

  async function handleSignOut() {
    await fetch("/api/admin/pilot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setAuthenticated(false);
    setApplications([]);
  }

  async function handleProvision(e: FormEvent<HTMLFormElement>, app: AdminPilotItem) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusyId(app.id);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/pilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "provision",
          applicationId: app.id,
          slugOverride: String(fd.get("slug") ?? app.desiredSlug),
          tierOverride: String(fd.get("tier") ?? app.requestedTier),
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: { loginUrl?: string; tenant?: { slug: string } };
        error?: { message?: string };
      } | null;

      if (!res.ok || !body?.ok) {
        setBanner({ text: body?.error?.message ?? "Provisioning failed.", isError: true });
        return;
      }
      setBanner({
        text: `Provisioned ${app.schoolName} (${body.data?.tenant?.slug ?? app.desiredSlug}).`,
        isError: false,
        loginUrl: body.data?.loginUrl,
      });
      await refreshApplications();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(app: AdminPilotItem) {
    setBusyId(app.id);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/pilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reject", applicationId: app.id }),
      });
      setBanner(
        res.ok
          ? { text: `Marked ${app.schoolName} as rejected.`, isError: false }
          : { text: "Could not reject application.", isError: true },
      );
      if (res.ok) await refreshApplications();
    } finally {
      setBusyId(null);
    }
  }

  if (!authenticated) {
    return (
      <Card className="mx-auto max-w-md p-6">
        <h1 className="text-xl font-bold text-slate-900">EduFlows Platform Admin</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter your platform <code>SUPERADMIN_API_KEY</code> to review pilot schools.
        </p>
        <form onSubmit={handleUnlock} className="mt-4 space-y-4">
          <input
            name="apiKey"
            type="password"
            required
            aria-label="Superadmin Key"
            placeholder="SUPERADMIN_API_KEY"
            className={INPUT_CLS}
          />
          {banner?.isError ? (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {banner.text}
            </p>
          ) : null}
          <button type="submit" className={`${BUTTON_PRIMARY_CLS} w-full`}>
            Unlock Console
          </button>
        </form>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pilot Onboarding Queue</h1>
          <p className="text-sm text-slate-600">
            Review school applications and provision active portals in one click.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={refreshApplications} className={BUTTON_SECONDARY_CLS}>
            Refresh
          </button>
          <button type="button" onClick={handleSignOut} className={BUTTON_SECONDARY_CLS}>
            Lock Console
          </button>
        </div>
      </div>

      {banner ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            banner.isError
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          <p className="font-medium">{banner.text}</p>
          {banner.loginUrl ? (
            <p className="mt-1 text-xs">
              School login URL:{" "}
              <a
                href={banner.loginUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono font-semibold underline"
              >
                {banner.loginUrl}
              </a>
            </p>
          ) : null}
        </div>
      ) : null}

      {applications.length === 0 ? (
        <Card className="p-6 text-sm text-slate-600">No pilot applications submitted yet.</Card>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => {
            const tone =
              app.status === "provisioned"
                ? "emerald"
                : app.status === "rejected"
                  ? "rose"
                  : "amber";

            return (
              <Card key={app.id} className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">{app.schoolName}</h2>
                  <Badge tone={tone}>{app.status}</Badge>
                  <Badge tone="indigo">{app.requestedTier}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {app.cityState} &middot; ~{app.estimatedStudents} students &middot; Contact:{" "}
                  {app.contactName} ({app.contactPhone})
                  {app.contactEmail ? ` · ${app.contactEmail}` : ""}
                </p>

                {app.status === "pending" || app.status === "approved" ? (
                  <form
                    onSubmit={(e) => handleProvision(e, app)}
                    className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4 sm:items-end"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700">
                        School Slug
                      </label>
                      <input name="slug" defaultValue={app.desiredSlug} className={INPUT_CLS} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">Tier</label>
                      <select name="tier" defaultValue={app.requestedTier} className={INPUT_CLS}>
                        <option value="free">free</option>
                        <option value="pro">pro</option>
                        <option value="enterprise">enterprise</option>
                      </select>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={busyId === app.id}
                        className={`${BUTTON_PRIMARY_CLS} flex-1`}
                      >
                        {busyId === app.id ? "Working..." : "Approve & Provision"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => handleReject(app)}
                        className={BUTTON_SECONDARY_CLS}
                      >
                        Reject
                      </button>
                    </div>
                  </form>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
