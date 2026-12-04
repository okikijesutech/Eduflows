import { Badge, BUTTON_PRIMARY_CLS, BUTTON_SECONDARY_CLS, Card } from "@/components/ui";
import { getRootDomain } from "@/server/tenancy/resolve";
import { SchoolFinder } from "../../school-finder";

export default function SchoolNotFoundPage() {
  const rootDomain = getRootDomain();
  const apexHref =
    process.env.NODE_ENV === "production" ? `https://${rootDomain}` : "http://localhost:3000";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-xl">
        <Card className="p-6 sm:p-8">
          <Badge tone="amber">School Portal Not Found</Badge>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            We couldn&apos;t find that school portal.
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            This school address may be inactive or misspelled. Search by your school&apos;s name
            below to jump to the right portal.
          </p>

          <SchoolFinder rootDomain={rootDomain} />

          <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row">
            <a href={apexHref} className={`${BUTTON_PRIMARY_CLS} flex-1`}>
              Back to EduFlows Home
            </a>
            <a
              href="mailto:hello@eduflows.ng?subject=EduFlows%20Pilot%20Application"
              className={`${BUTTON_SECONDARY_CLS} flex-1`}
            >
              Join Pilot / Get Help
            </a>
          </div>
        </Card>
      </div>
    </main>
  );
}
