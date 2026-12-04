import Link from "next/link";
import { Badge } from "@/components/ui";
import { getRootDomain } from "@/server/tenancy/resolve";
import { PilotForm } from "./pilot-form";

type Tier = "free" | "pro" | "enterprise";

function parseTier(raw: string | undefined): Tier {
  if (raw === "free" || raw === "pro" || raw === "enterprise") {
    return raw;
  }
  return "pro";
}

export default async function PilotPage({
  searchParams,
}: {
  searchParams: Promise<{ tier?: string }>;
}) {
  const { tier } = await searchParams;
  const initialTier = parseTier(tier);
  const rootDomain = getRootDomain();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="text-lg font-bold tracking-tight text-slate-900">
            EduFlows
          </Link>
          <Link href="/" className="text-sm font-medium text-indigo-700 hover:underline">
            &larr; Back to Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
        <div className="mb-6">
          <Badge tone="indigo">100-School Nigeria Pilot</Badge>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Apply to Onboard Your School
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Reserve your school&apos;s clean subdomain, select your plan, and our team will
            provision your portal and help import your student roster.
          </p>
        </div>

        <PilotForm initialTier={initialTier} rootDomain={rootDomain} />
      </main>
    </div>
  );
}
