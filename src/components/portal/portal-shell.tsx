import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui";
import type { MembershipRole } from "@/server/db";
import { NavIcon, type NavIconName } from "./nav-icons";
import { SignOutButton } from "./sign-out-button";

interface NavItem {
  href: string;
  label: string;
  icon: NavIconName;
}

function getNavConfig(role: MembershipRole): {
  primaryTabs: NavItem[];
  overflowItems: NavItem[];
  allItems: NavItem[];
} {
  const home: NavItem = { href: "/portal", label: "Home", icon: "home" };
  const roster: NavItem = { href: "/portal/roster", label: "Roster", icon: "roster" };
  const attend: NavItem = { href: "/portal/attendance", label: "Attend", icon: "attend" };
  const results: NavItem = { href: "/portal/results", label: "Results", icon: "results" };
  const fees: NavItem = { href: "/portal/fees", label: "Fees", icon: "fees" };
  const lessons: NavItem = { href: "/portal/lessons", label: "Lessons", icon: "lessons" };
  const notices: NavItem = { href: "/portal/announcements", label: "Notices", icon: "notices" };
  const admissions: NavItem = { href: "/portal/admissions", label: "Intake", icon: "admissions" };

  if (role === "admin") {
    return {
      primaryTabs: [home, roster, fees, results],
      overflowItems: [attend, admissions, lessons, notices],
      allItems: [home, roster, attend, results, fees, admissions, lessons, notices],
    };
  }

  if (role === "teacher") {
    return {
      primaryTabs: [home, attend, results, lessons, notices],
      overflowItems: [],
      allItems: [home, attend, results, lessons, notices],
    };
  }

  // parent or student
  return {
    primaryTabs: [home, results, fees, notices],
    overflowItems: [],
    allItems: [home, results, fees, notices],
  };
}

export function PortalShell({
  schoolName,
  role,
  activePath,
  children,
}: {
  schoolName: string;
  role: MembershipRole;
  activePath: string;
  children: ReactNode;
}) {
  const { primaryTabs, overflowItems, allItems } = getNavConfig(role);

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex print:hidden">
        <div className="mb-6 border-b border-slate-100 pb-4">
          <p className="truncate text-base font-bold text-slate-900">{schoolName}</p>
          <div className="mt-1.5">
            <Badge tone="indigo">{role}</Badge>
          </div>
        </div>
        <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-1">
          {allItems.map((item) => {
            const active = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-700 ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 border-t border-slate-100 pt-4">
          <SignOutButton />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 md:hidden print:hidden">
          <p className="truncate text-base font-bold text-slate-900">{schoolName}</p>
          <div className="flex shrink-0 items-center gap-2">
            <Badge tone="indigo">{role}</Badge>
            <SignOutButton compact />
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10 print:p-0">
          {children}
        </main>
      </div>

      {/* Fixed Mobile Bottom Tab Bar (NN/g: 4-5 items max, always visible 1-word labels) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-xs md:hidden print:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto flex max-w-md items-stretch justify-around">
          {primaryTabs.map((item) => {
            const active = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-indigo-700 ${
                  active ? "text-indigo-700" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {overflowItems.length > 0 ? (
            <details className="relative flex flex-1">
              <summary className="flex min-h-[56px] w-full cursor-pointer list-none flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-700">
                <NavIcon name="more" />
                <span>More</span>
              </summary>
              <div className="absolute right-2 bottom-16 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                {overflowItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex min-h-[48px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <NavIcon name={item.icon} />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            </details>
          ) : null}
        </div>
      </nav>
    </div>
  );
}
