import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Lightbulb,
  Rocket,
  Users,
} from "lucide-react";

export const metadata = {
  title: "Programs | eDCI MNNIT",
  description:
    "Explore the Startup Talent Bridge and Startup Incubation Programs run by eDCI at IIHMF, MNNIT Allahabad.",
};

const PROGRAMS = [
  {
    id: "talent-bridge",
    badge: "For Students",
    title: "Startup Talent Bridge",
    description:
      "Connect directly with MNNIT-incubated and partner startups for internships and project roles. Clear terms, skill-based matching, and one campus point of contact.",
    icon: Briefcase,
    highlights: [
      "Verified startups from IIHMF and partner hubs",
      "Role, work mode, and stipend shared upfront",
      "Application tracking and interview scheduling in one portal",
    ],
    ctaLabel: "Apply as a Student",
    ctaHref: "/sign-up",
    accent: "purple",
  },
  {
    id: "incubation",
    badge: "For Founders",
    title: "Startup Incubation Program",
    description:
      "Turn an early campus idea into a working prototype with mentorship, workspace, and ecosystem support through IIHMF at MNNIT Allahabad.",
    icon: Rocket,
    highlights: [
      "Guided mentorship from founders and faculty",
      "Co-working access and prototyping support at IIHMF",
      "Connections to industry partners and student talent",
    ],
    ctaLabel: "Enquire About Incubation",
    ctaHref: "/contact",
    accent: "amber",
  },
];

const SUPPORT_PILLARS = [
  {
    step: "01",
    title: "Mentorship",
    description: "Practical feedback on product, engineering, and go-to-market.",
    icon: Users,
  },
  {
    step: "02",
    title: "Skill Matching",
    description: "Roles aligned with real student strengths across all branches.",
    icon: Briefcase,
  },
  {
    step: "03",
    title: "Idea to Prototype",
    description: "Structured support to move from concept to working demo.",
    icon: Lightbulb,
  },
];

export default function ProgramsPage() {
  return (
    <div className="bg-white text-zinc-900 dark:bg-black dark:text-white">
      <section className="relative overflow-hidden border-b border-zinc-200 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-100/70 via-white to-white dark:border-zinc-900 dark:from-purple-950/35 dark:via-black dark:to-black">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-purple-800 dark:border-purple-400/30 dark:bg-purple-400/10 dark:text-purple-300">
            <span>eDCI Programs • IIHMF</span>
          </div>

          <h1 className="mt-6 max-w-3xl text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-5xl">
            Programs built for students and early-stage builders.
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-lg">
            Whether you want hands-on experience at a startup or support to
            build your own venture, eDCI connects you with the right track at
            MNNIT Allahabad.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {PROGRAMS.map((program) => {
            const Icon = program.icon;
            const isAmber = program.accent === "amber";

            return (
              <div
                key={program.id}
                className={`flex flex-col justify-between rounded-2xl border p-8 ${
                  isAmber
                    ? "border-amber-500/30 bg-gradient-to-br from-amber-50 via-white to-white dark:border-amber-400/30 dark:from-amber-500/10 dark:via-zinc-950 dark:to-black"
                    : "border-purple-500/30 bg-gradient-to-br from-purple-50 via-white to-white dark:border-purple-400/30 dark:from-purple-500/10 dark:via-zinc-950 dark:to-black"
                }`}
              >
                <div>
                  <div
                    className={`inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest ${
                      isAmber
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-purple-700 dark:text-purple-300"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{program.badge}</span>
                  </div>

                  <h2 className="mt-3 text-2xl font-bold text-zinc-900 dark:text-white sm:text-3xl">
                    {program.title}
                  </h2>

                  <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-base">
                    {program.description}
                  </p>

                  <ul className="mt-6 space-y-2.5 text-sm text-zinc-700 dark:text-zinc-300">
                    {program.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                            isAmber ? "bg-amber-500" : "bg-purple-500"
                          }`}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Link
                    href={program.ctaHref}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-zinc-900 px-6 text-sm font-semibold text-white transition hover:bg-zinc-700 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                  >
                    {program.ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="border-t border-zinc-200 bg-zinc-50/70 py-20 dark:border-zinc-900 dark:bg-zinc-950/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
              How We Support You
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
              Structured from first step to outcome
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {SUPPORT_PILLARS.map((pillar) => {
              const Icon = pillar.icon;

              return (
                <div
                  key={pillar.step}
                  className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-black"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold tracking-widest text-amber-600 dark:text-amber-400">
                      {pillar.step}
                    </span>
                    <Icon className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-zinc-900 dark:text-white">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
