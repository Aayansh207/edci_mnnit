import Link from "next/link";
import {
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Files,
  FileText,
  GraduationCap,
  User,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { ROLES } from "@/constants/roles";

const SUMMARY_CARDS = [
  {
    label: "Profile completion",
    value: "Pending",
    icon: User,
    iconBox: "bg-indigo-50 text-indigo-600",
    href: "/student/profile",
  },
  {
    label: "Live openings",
    value: "—",
    icon: BriefcaseBusiness,
    iconBox: "bg-emerald-50 text-emerald-700",
    href: "/student/openings",
  },
  {
    label: "My applications",
    value: "0",
    icon: Files,
    iconBox: "bg-sky-50 text-sky-600",
    href: "/student/applications",
  },
  {
    label: "Upcoming interviews",
    value: "0",
    icon: CalendarDays,
    iconBox: "bg-amber-50 text-amber-600",
    href: "/student/interviews",
  },
];

const CHECKLIST = [
  {
    title: "Complete personal profile",
    detail: "Add phone number, links, and basic details.",
    href: "/student/profile",
    icon: User,
  },
  {
    title: "Add academic records",
    detail: "Enter branch, passing year, CGPA, and backlogs.",
    href: "/student/academics",
    icon: GraduationCap,
  },
  {
    title: "Upload your resume",
    detail: "Set a default PDF resume for quick applications.",
    href: "/student/resumes",
    icon: FileText,
  },
];

export default async function StudentDashboardPage() {
  const user = await requireRole([ROLES.STUDENT]);
  const today = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Student overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Welcome back, {user.firstName || user.fullName || "Student"}
          </p>
        </div>
        <p className="text-sm text-slate-500">{today}</p>
      </div>

      {/* 4 KPI Summary Cards (Matches Yash Admin Dashboard) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SUMMARY_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {card.label}
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {card.value}
                </p>
              </div>
              <span
                className={`grid size-10 place-items-center rounded-xl ${card.iconBox}`}
              >
                <Icon size={19} />
              </span>
            </Link>
          );
        })}
      </div>

      {/* Middle Split Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Getting started checklist
            </h2>
            <span className="text-xs font-medium text-slate-500">
              3 steps
            </span>
          </div>

          <div className="mt-5 space-y-3">
            {CHECKLIST.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 transition hover:border-indigo-300 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                      <Icon size={17} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500">{item.detail}</p>
                    </div>
                  </div>
                  <CheckCircle2 size={18} className="shrink-0 text-slate-300" />
                </Link>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Interview schedule
            </h2>
            <Link
              href="/student/interviews"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              View all
            </Link>
          </div>
          <p className="mt-8 text-center text-sm text-slate-500">
            No interviews scheduled yet.
          </p>
        </section>
      </div>

      {/* Bottom Applications Panel */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Recent applications
          </h2>
          <Link
            href="/student/applications"
            className="text-xs font-semibold text-indigo-600 hover:underline"
          >
            View all
          </Link>
        </div>
        <p className="mt-6 text-sm text-slate-500">
          You haven&apos;t applied to any openings yet.{" "}
          <Link
            href="/student/openings"
            className="font-semibold text-indigo-600 hover:underline"
          >
            Browse openings
          </Link>
        </p>
      </section>
    </div>
  );
}

