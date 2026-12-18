import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function StudentOpeningDetailPage({ params }) {
  return (
    <div className="space-y-6">
      <Link
        href="/student/openings"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline"
      >
        <ArrowLeft size={16} />
        Back to openings
      </Link>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Opening details
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Opening ID: <span className="font-mono">{params.id}</span>
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Eligibility &amp; application
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Ready to connect to{" "}
          <code className="text-xs">
            /api/v1/student/openings/{params.id}/eligibility
          </code>
          .
        </p>
      </section>
    </div>
  );
}

