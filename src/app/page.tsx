export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
        <span className="inline-flex rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          EduFlows Nigeria
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
          School operations, built for Nigerian private schools.
        </h1>
        <p className="mt-3 text-base text-slate-600">
          Visit your school&apos;s dedicated subdomain portal to sign in, mark attendance, check
          term results, or apply for admission.
        </p>
      </div>
    </main>
  );
}
