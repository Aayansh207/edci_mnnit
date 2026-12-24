import Link from "next/link";
import ui from "@/components/layout/public.module.css";
import PublicPageHeader from "../public-page-header";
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
    ctaLabel: "Apply as Startup",
    ctaHref: "/contact",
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
    <div className={ui.innerPage}>
      <PublicPageHeader
        variant="programs"
        label="eDCI Programs • IIHMF"
        title="Programs built for students"
        accent={<>and <span className="whitespace-nowrap">early-stage</span> builders.</>}
      >
        Whether you want hands-on experience at a startup or support to
        build your own venture, eDCI connects you with the right track at
        MNNIT Allahabad.
      </PublicPageHeader>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {PROGRAMS.map((program) => {
            const Icon = program.icon;

            return (
              <div
                key={program.id}
                data-public-reveal="card"
                className={`${ui.callout} ${program.id === "incubation" ? ui.blue : ""} flex flex-col justify-between p-6 sm:p-8`}
              >
                <div>
                  <div
                    className={`${ui.accent} inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{program.badge}</span>
                  </div>

                  <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
                    {program.title}
                  </h2>

                  <p className={`${ui.muted} mt-3 text-sm leading-relaxed sm:text-base`}>
                    {program.description}
                  </p>

                  <ul className={`${ui.muted} mt-6 space-y-2.5 text-sm`}>
                    {program.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--public-accent)]"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Link
                    href={program.ctaHref}
                    className={ui.primary}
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

      <section className={`${ui.band} border-t py-20`}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div data-public-reveal="section" className="max-w-2xl">
            <p className={`${ui.accent} text-xs font-semibold uppercase tracking-widest`}>
              How We Support You
            </p>
            <h2 className={`${ui.sectionTitle} mt-2`}>
              Structured from first step to outcome
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {SUPPORT_PILLARS.map((pillar) => {
              const Icon = pillar.icon;

              return (
                <div
                  key={pillar.step}
                  data-public-reveal="card"
                  className={`${ui.card} p-6`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`${ui.accent} text-sm font-bold tracking-widest`}>
                      {pillar.step}
                    </span>
                    <Icon className={`${ui.accent} h-5 w-5`} />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">
                    {pillar.title}
                  </h3>
                  <p className={`${ui.muted} mt-2 text-sm leading-relaxed`}>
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
