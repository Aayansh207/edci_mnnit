import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Lightbulb,
  Mail,
  Sparkles,
} from "lucide-react";

const EXPECTATIONS = [
  {
    number: "01",
    title: "Known startups",
    description: "Incubated at MNNIT or our partner hubs.",
  },
  {
    number: "02",
    title: "Clear terms",
    description: "Role, mode and stipend stated up front.",
  },
  {
    number: "03",
    title: "Skill-based matching",
    description: "Put forward only for roles that fit you.",
  },
  {
    number: "04",
    title: "One campus contact",
    description: "eDCI coordinates shortlists and interviews.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Complete your profile",
    description: "Join MNNIT's verified talent pool",
  },
  {
    step: "02",
    title: "Startups post roles",
    description: "MNNIT-incubated and partner startups",
  },
  {
    step: "03",
    title: "Skill-based matching",
    description: "Matched to roles that fit your skills",
  },
  {
    step: "04",
    title: "Interview",
    description: "Meet the startup team",
  },
  {
    step: "05",
    title: "Join",
    description: "Start working on agreed terms",
  },
];

const ROLE_DOMAINS = [
  "Software & AI/ML",
  "Embedded & IoT",
  "Mechanical & CAD",
  "Product & Ops",
  "Marketing",
  "Finance & Analytics",
];

export default function AboutPage() {
  return (
    <div className="bg-white text-zinc-900 dark:bg-black dark:text-white">
      {/* 1. Hero / Who We Are */}
      <section className="relative overflow-hidden border-b border-zinc-200 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-100/70 via-white to-white dark:border-zinc-900 dark:from-purple-950/35 dark:via-black dark:to-black">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>For MNNIT Students • Startup Talent Bridge</span>
          </div>

          <h1 className="mt-6 max-w-4xl text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-5xl lg:text-6xl">
            Startups need hands.
            <span className="block text-purple-700 dark:text-purple-300">
              You need experience.
            </span>
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-lg">
            <strong className="text-zinc-950 dark:text-white">
              eDCI connects the two.
            </strong>{" "}
            eDCI is the Entrepreneurial Development Cell of{" "}
            <strong className="text-zinc-950 dark:text-white">IIHMF</strong>,
            the incubation hub of{" "}
            <strong className="text-zinc-950 dark:text-white">
              MNNIT Allahabad
            </strong>{" "}
            — helping students gain real startup experience before they
            graduate.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/sign-up"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-zinc-900 px-6 text-sm font-semibold text-white transition hover:bg-zinc-700 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
            >
              Join Talent Bridge
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/programs"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-zinc-300 px-6 text-sm font-semibold text-zinc-900 transition hover:border-purple-500/60 hover:bg-zinc-100 dark:border-zinc-700 dark:text-white dark:hover:border-purple-400/60 dark:hover:bg-zinc-900"
            >
              Explore Programs
            </Link>
          </div>
        </div>
      </section>

      {/* 2. What You Can Expect (01 - 04) */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
            What You Can Expect
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-4xl">
            Built for clarity, trust, and real work
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {EXPECTATIONS.map((item) => (
            <div
              key={item.number}
              className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 transition hover:border-purple-500/40 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <span className="text-sm font-bold tracking-widest text-amber-600 dark:text-amber-400">
                {item.number}
              </span>
              <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. How It Works at MNNIT (01 - 05) + Roles */}
      <section className="border-y border-zinc-200 bg-zinc-50/70 py-20 dark:border-zinc-900 dark:bg-zinc-950/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
              Startup Talent Bridge
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-4xl">
              How it works at MNNIT.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-black"
              >
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-500/15 text-xs font-bold text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
                  {item.step}
                </div>
                <h3 className="mt-4 text-base font-semibold text-zinc-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {item.description}
                </p>
              </div>
            ))}
          </div>

          {/* Roles — Every Branch Welcome */}
          <div className="mt-14">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
              Roles • Every Branch Welcome
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {ROLE_DOMAINS.map((role) => (
                <span
                  key={role}
                  className="rounded-lg border border-amber-500/30 bg-white px-4 py-2 text-sm font-medium text-zinc-800 dark:border-amber-400/30 dark:bg-zinc-950 dark:text-zinc-200"
                >
                  {role}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Startup Incubation Callout (IIHMF) + Contact Strip */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-50 via-white to-white p-8 dark:border-amber-400/30 dark:from-amber-500/15 dark:via-zinc-950 dark:to-black lg:col-span-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-700 dark:text-amber-300">
              <Lightbulb className="h-4 w-4" />
              <span>Got Your Own Idea?</span>
            </div>
            <h2 className="mt-3 text-2xl font-bold text-zinc-900 dark:text-white sm:text-3xl">
              Startup Incubation Program
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-base">
              Get incubated at MNNIT&apos;s incubation centre (IIHMF). Build
              your prototype with mentorship, workspace, and ecosystem support.
            </p>
            <Link
              href="/programs"
              className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-amber-700 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-200"
            >
              Learn about incubation
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-zinc-50 p-8 dark:border-zinc-800 dark:bg-zinc-950">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
                <Building2 className="h-4 w-4" />
                <span>eDCI • IIHMF • MNNIT Allahabad</span>
              </div>
              <h3 className="mt-3 text-xl font-semibold text-zinc-900 dark:text-white">
                Have questions?
              </h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Reach out to the campus team for Startup Talent Bridge or
                incubation queries.
              </p>
            </div>

            <div className="mt-6 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                <span>edci@iihmf.in</span>
              </p>
              <p className="text-xs text-zinc-500">Instagram: @edci_mnnit</p>
              <Link
                href="/contact"
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-purple-700 hover:text-purple-900 dark:text-purple-300 dark:hover:text-purple-200"
              >
                Send an enquiry
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
