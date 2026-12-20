import Link from "next/link";
import { ArrowRight, UserCheck } from "lucide-react";

export default function ProfileRequired({ action = "browsing openings and checking eligibility" }) {
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
      <div className="flex items-start gap-3">
        <UserCheck
          size={22}
          className="mt-0.5 shrink-0 text-amber-700"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-base font-semibold text-amber-950">
            Create your student profile first
          </h2>
          <p className="mt-1 text-sm text-amber-900">
            You need a saved student profile before {action}.
          </p>
          <Link
            href="/student/profile"
            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Go to profile
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
