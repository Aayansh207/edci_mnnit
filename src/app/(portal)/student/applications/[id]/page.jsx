import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function StudentApplicationDetailPage({ params }) {
  return (
    <div className="space-y-6">
      <Link
        href="/student/applications"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline"
      >
        <ArrowLeft size={16} />
        Back to applications
      </Link>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Application details
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Application ID: <span className="font-mono">{params.id}</span>
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Status timeline
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Application status history will appear here once connected to the API.
        </p>
      </section>
    </div>
  );
}

