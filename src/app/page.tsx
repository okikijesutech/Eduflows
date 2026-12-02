import dynamic from "next/dynamic";
import { Badge, BUTTON_PRIMARY_CLS, BUTTON_SECONDARY_CLS, Card } from "@/components/ui";
import { getRootDomain } from "@/server/tenancy/resolve";

const SchoolFinder = dynamic(() =>
  import("./school-finder").then((mod) => ({ default: mod.SchoolFinder })),
);

const FEATURES = [
  {
    title: "Offline-Tolerant Attendance & Parent Alerts",
    desc: "Teachers mark attendance even when 3G drops. Parents automatically receive SMS/WhatsApp absence alerts once synced.",
  },
  {
    title: "Printable WAEC (A1–F9) Report Cards",
    desc: "Enter CA & exam scores offline, compute class positions, and print school-branded report cards with your own logo and stamp.",
  },
  {
    title: "Paystack & Monnify Fee Collection",
    desc: "Generate termly NGN invoices, accept cards or dedicated Monnify bank-transfer accounts per student, and track arrears.",
  },
  {
    title: "Curriculum AI Lesson Notes",
    desc: "Generate BECE/NERDC-grounded lesson notes for JSS 1 Basic Science & Math, reviewable by school admins with zero student PII.",
  },
];

const TIERS = [
  {
    name: "Free",
    price: "₦0",
    period: "for small starter schools",
    highlight: false,
    items: [
      "Up to 150 students",
      "Subdomain portal & admissions form",
      "Roster CSV import",
      "Daily attendance tracking",
    ],
  },
  {
    name: "Pro",
    price: "₦25,000",
    period: "per term (AFED Pilot)",
    highlight: true,
    items: [
      "Up to 1,500 students",
      "Parent SMS/WhatsApp absence alerts",
      "WAEC report cards & fee collection",
      "AI lesson notes (JSS 1 slice)",
    ],
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "for multi-campus school groups",
    highlight: false,
    items: [
      "Unlimited students & campuses",
      "Dedicated onboarding & SLA",
      "Custom fee & bank payout setup",
      "Priority WhatsApp & phone support",
    ],
  },
];

export default function HomePage() {
  const rootDomain = getRootDomain();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-slate-900">EduFlows</span>
            <Badge tone="indigo">Nigeria Pilot</Badge>
          </div>
          <nav
            aria-label="Landing navigation"
            className="flex items-center gap-4 text-sm font-medium"
          >
            <a href="#features" className="text-slate-600 hover:text-slate-900">
              Features
            </a>
            <a href="#pricing" className="text-slate-600 hover:text-slate-900">
              Pricing
            </a>
            <a
              href="#pilot"
              className="rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
            >
              Join Pilot
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:py-16">
        {/* Hero */}
        <section className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <Badge tone="emerald">AFED 100-School Pilot Open</Badge>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Attendance, WAEC report cards, and school fees—built for Nigerian private schools.
            </h1>
            <p className="mt-4 text-base text-slate-600">
              Run your entire school on one fast, mobile-first platform that works on low-end
              Android phones and weak 3G networks.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#pilot" className={BUTTON_PRIMARY_CLS}>
                Join the AFED Pilot
              </a>
              <a href="#pricing" className={BUTTON_SECONDARY_CLS}>
                View Pricing
              </a>
            </div>
          </div>

          <Card className="lg:col-span-5">
            <h2 className="text-base font-semibold text-slate-900">Open Your School Portal</h2>
            <p className="mt-1 text-sm text-slate-600">
              Teachers, parents, and admins sign in on their school&apos;s subdomain.
            </p>
            <SchoolFinder rootDomain={rootDomain} />
          </Card>
        </section>

        {/* Trust Strip */}
        <section
          aria-label="Compliance and reliability highlights"
          className="mt-12 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-center text-xs font-semibold text-slate-700 sm:grid-cols-4"
        >
          <div>NDPA 2023 Compliant</div>
          <div>Built for Low-End Android &amp; 3G</div>
          <div>Database-Enforced School Isolation</div>
          <div>Hosted in London (lhr1) for Lagos Speed</div>
        </section>

        {/* Features */}
        <section id="features" className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Everything your pilot school needs—nothing bloated
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Focused modules designed for proprietors, bursars, teachers, and parents.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <Card key={f.title}>
                <h3 className="text-base font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{f.desc}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Simple NGN Pricing</h2>
          <p className="mt-2 text-sm text-slate-600">
            Start free or join the AFED pilot on Pro for ~1,500 students.
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {TIERS.map((tier) => (
              <Card
                key={tier.name}
                className={
                  tier.highlight ? "border-2 border-indigo-700 ring-2 ring-indigo-700/10" : ""
                }
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">{tier.name}</h3>
                  {tier.highlight ? <Badge tone="indigo">Recommended</Badge> : null}
                </div>
                <p className="mt-3 text-3xl font-bold text-slate-900">{tier.price}</p>
                <p className="text-xs text-slate-500">{tier.period}</p>
                <ul className="mt-4 space-y-2 text-sm text-slate-700">
                  {tier.items.map((item) => (
                    <li key={item}>&bull; {item}</li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </section>

        {/* Pilot Onboarding CTA */}
        <section id="pilot" className="mt-16">
          <Card className="bg-indigo-950 text-white">
            <h2 className="text-xl font-bold sm:text-2xl">
              Ready to onboard your school to the AFED Pilot?
            </h2>
            <p className="mt-2 text-sm text-indigo-100">
              We provision your school subdomain, import your student roster CSV, and train your
              teachers in under 30 minutes.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href="mailto:hello@eduflows.ng?subject=EduFlows%20AFED%20Pilot%20Onboarding"
                className="inline-flex min-h-[48px] items-center justify-center rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-indigo-950 hover:bg-indigo-50"
              >
                Request Pilot Onboarding
              </a>
            </div>
          </Card>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        EduFlows Nigeria &middot; NDPA 2023 Compliant &middot; Built for Nigerian Private Schools
      </footer>
    </div>
  );
}
