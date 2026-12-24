import Link from "next/link";
import ui from "@/components/layout/public.module.css";
import PublicPageHeader from "../public-page-header";
import {
  ArrowRight,
  Building2,
  Lightbulb,
  Mail,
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
    <div className={ui.innerPage}>
      <PublicPageHeader
        variant="about"
        label="For MNNIT Students • Startup Talent Bridge"
        title="Startups need hands."
        accent="You need experience."
        actions={
          <>
            <Link href="/sign-up" className={ui.primary}>
              Apply Now
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/programs" className={ui.secondary}>Explore Programs</Link>
          </>
        }
      >
        <strong>eDCI connects the two.</strong>{" "}
        eDCI is the Entrepreneurial Development Cell of <strong>IIHMF</strong>,
        the incubation hub of <strong>MNNIT Allahabad</strong> — helping students
        gain real startup experience before they graduate.
      </PublicPageHeader>

      {/* 2. What You Can Expect (01 - 04) */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div data-public-reveal="section" className="max-w-2xl">
          <p className={`${ui.accent} text-xs font-semibold uppercase tracking-widest`}>
            What You Can Expect
          </p>
          <h2 className={`${ui.sectionTitle} mt-2`}>
            Built for clarity, trust, and real work
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {EXPECTATIONS.map((item) => (
            <div
              key={item.number}
              data-public-reveal="card"
              className={`${ui.card} p-6`}
            >
              <span className={`${ui.accent} text-sm font-bold tracking-widest`}>
                {item.number}
              </span>
              <h3 className="mt-3 text-lg font-semibold">
                {item.title}
              </h3>
              <p className={`${ui.muted} mt-2 text-sm leading-relaxed`}>
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. How It Works at MNNIT (01 - 05) + Roles */}
      <section className={`${ui.band} border-y py-20`}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div data-public-reveal="section" className="max-w-2xl">
            <p className={`${ui.accent} text-xs font-semibold uppercase tracking-widest`}>
              Startup Talent Bridge
            </p>
            <h2 className={`${ui.sectionTitle} mt-2`}>
              How it works at MNNIT.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                data-public-reveal="card"
                className={`${ui.card} p-5`}
              >
                <div className={`${ui.icon} inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold`}>
                  {item.step}
                </div>
                <h3 className="mt-4 text-base font-semibold">
                  {item.title}
                </h3>
                <p className={`${ui.muted} mt-1.5 text-xs leading-relaxed`}>
                  {item.description}
                </p>
              </div>
            ))}
          </div>

          {/* Roles — Every Branch Welcome */}
          <div data-public-reveal="section" className="mt-14">
            <p className={`${ui.accent} text-xs font-semibold uppercase tracking-widest`}>
              Roles • Every Branch Welcome
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {ROLE_DOMAINS.map((role) => (
                <span
                  key={role}
                  className="rounded-full border border-[var(--public-edge)] bg-[var(--public-card)] px-4 py-2 text-sm font-medium"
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
          <div data-public-reveal="card" className={`${ui.callout} p-8 lg:col-span-2`}>
            <div className={`${ui.accent} inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest`}>
              <Lightbulb className="h-4 w-4" />
              <span>Got Your Own Idea?</span>
            </div>
            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              Startup Incubation Program
            </h2>
            <p className={`${ui.muted} mt-3 max-w-xl text-sm leading-relaxed sm:text-base`}>
              Get incubated at MNNIT&apos;s incubation centre (IIHMF). Build
              your prototype with mentorship, workspace, and ecosystem support.
            </p>
            <Link
              href="/programs"
              className={`${ui.link} mt-6 inline-flex items-center gap-2 text-sm font-semibold`}
            >
              Learn about incubation programs
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div data-public-reveal="card" className={`${ui.card} flex flex-col justify-between p-8`}>
            <div>
              <div className={`${ui.accent} inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest`}>
                <Building2 className="h-4 w-4" />
                <span>eDCI • IIHMF • MNNIT Allahabad</span>
              </div>
              <h3 className="mt-3 text-xl font-semibold">
                Have questions?
              </h3>
              <p className={`${ui.muted} mt-2 text-sm`}>
                Reach out to the campus team for Startup Talent Bridge or
                incubation queries.
              </p>
            </div>

            <div className={`${ui.muted} mt-6 space-y-2 text-sm`}>
              <p className="flex items-center gap-2">
                <Mail className={`${ui.accent} h-4 w-4`} />
                <span>edci@iihmf.in</span>
              </p>
              <p className={`${ui.muted} text-xs`}>Instagram: @edci_mnnit</p>
              <Link
                href="/contact"
                className={`${ui.link} mt-3 inline-flex items-center gap-1.5 text-sm font-semibold`}
              >
                Contact Us
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
