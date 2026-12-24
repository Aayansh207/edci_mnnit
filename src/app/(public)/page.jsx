import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  GraduationCap,
  Layers,
  Rocket,
  ShieldCheck,
  Users,
} from "lucide-react";
import HomeReveals from "@/components/layout/home-reveals";
import styles from "./home.module.css";

const ECOSYSTEM_PILLARS = [
  {
    label: "Unified Platform",
    value: "3-in-1 Hub",
    description: "Student recruitment, startup engagement & EDC operations",
    icon: Layers,
  },
  {
    label: "For MNNIT Students",
    value: "Verified Drives",
    description: "Transparent eligibility checks & real-time status tracking",
    icon: GraduationCap,
  },
  {
    label: "Venture Support",
    value: "Ideation to Scale",
    description: "Structured mentorship, pitch reviews & incubation pathways",
    icon: Rocket,
  },
  {
    label: "Trusted Process",
    value: "EDC Curated",
    description: "Every opening and application vetted by EDC MNNIT",
    icon: ShieldCheck,
  },
];

const CORE_PROGRAMS = [
  {
    title: "Recruitment & Internship Drives",
    tag: "Student Portal",
    description:
      "Browse EDC-verified startup and industry openings, verify your academic eligibility automatically, submit tailored resumes, and track interview schedules in one place.",
    href: "/programs",
    icon: Briefcase,
  },
  {
    title: "Startup Incubation & Mentorship",
    tag: "Incubation",
    description:
      "Structured campus support for early-stage student founders — from problem validation and prototype building to mentor office hours and investor readiness.",
    href: "/programs",
    icon: Rocket,
  },
  {
    title: "Flagship Events & Bootcamps",
    tag: "Community",
    description:
      "Hands-on workshops, founder fireside chats, pitch competitions, and annual entrepreneurship summits designed to turn campus ideas into viable ventures.",
    href: "/events",
    icon: Calendar,
  },
];

const PORTAL_STEPS = [
  {
    step: "01",
    title: "Build Your Student Profile",
    description:
      "Sign in, complete your personal and academic profile, and upload verified resumes securely.",
  },
  {
    step: "02",
    title: "Discover Eligible Openings",
    description:
      "Explore published internship and placement roles with instant server-checked eligibility.",
  },
  {
    step: "03",
    title: "Apply & Track Interviews",
    description:
      "Submit applications in one click, monitor verification timelines, and view interview details.",
  },
];

export default function HomePage() {
  return (
    <div id="public-home" className={styles.page + " bg-white text-zinc-900 dark:bg-black dark:text-white"}>
      <HomeReveals />
      <section
        aria-labelledby="home-heading"
        className={styles.hero + " border-b border-violet-100 dark:border-violet-950"}
      >
        <div className={styles.art} aria-hidden="true">
          <div className={styles.orbit}>
            <div className={styles.orbitCore} />
            <div className={styles.orbitTracks}>
              <div className={styles.orbitLine} />
              <div className={styles.orbitLine} />
              <div className={styles.orbitLine} />
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-7 sm:py-28 lg:px-8 lg:py-32">
          <p className="mb-5 text-sm font-bold tracking-wide text-violet-800 dark:text-violet-200">
            Entrepreneurship Development Cell
          </p>
          <h1 id="home-heading" className={styles.heroTitle}>
            Innovation and entrepreneurship <span className={styles.heroAccent}>at MNNIT</span>
          </h1>
          <p className="mt-6 max-w-[47ch] text-base leading-relaxed text-zinc-700 dark:text-zinc-300 sm:text-lg">
            Explore campus recruitment opportunities, get support for a startup,
            and connect with mentors and industry partners at MNNIT Allahabad.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/sign-up"
              className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-violet-800 px-5 text-sm font-bold text-white transition-colors hover:bg-violet-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-700 dark:bg-violet-200 dark:text-violet-950 dark:hover:bg-violet-100 dark:focus-visible:outline-violet-200"
            >
              Get Started
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/programs"
              className="inline-flex min-h-12 items-center rounded-lg border border-violet-300 bg-white/70 px-5 text-sm font-bold text-violet-950 transition-colors hover:border-violet-500 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-700 dark:border-violet-400/50 dark:bg-violet-950/30 dark:text-white dark:hover:bg-violet-950/70 dark:focus-visible:outline-violet-200"
            >
              Explore Programs
            </Link>
          </div>
        </div>
      </section>

      <ul
        data-home-reveal
        aria-label="What the EDCI portal offers"
        className="mx-auto grid max-w-7xl gap-6 px-5 py-12 sm:grid-cols-2 sm:px-7 lg:grid-cols-4 lg:px-8"
      >
        {ECOSYSTEM_PILLARS.map(({ label, value, description, icon: Icon }) => (
          <li key={label} className="border-t border-zinc-200 pt-5 dark:border-zinc-800">
            <div className="flex items-center gap-2 text-sm font-semibold text-violet-800 dark:text-violet-300">
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {label}
            </div>
            <p className="mt-2 text-xl font-extrabold tracking-tight">{value}</p>
            <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{description}</p>
          </li>
        ))}
      </ul>

      <section className="border-y border-zinc-200 bg-zinc-50/70 py-20 dark:border-zinc-900 dark:bg-zinc-950/50">
        <div data-home-reveal className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 sm:px-7 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
              About EDCI MNNIT
            </p>
            <h2 className={styles.sectionTitle + " mt-3"}>
              Bridging Campus Talent with Real-World Ventures
            </h2>
            <p className="mt-5 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
              Modelled after premier institute innovation ecosystems, EDCI at
              MNNIT Allahabad brings together student builders, early-stage
              startups, alumni mentors, and recruiters under a single structured
              digital platform.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400" />
                <span>
                  Centralized academic profiles, resume management, and
                  transparent eligibility verification.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400" />
                <span>
                  Curated internship and full-time roles vetted by the EDC
                  administrative team.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400" />
                <span>
                  Hands-on workshops, speaker sessions, and startup incubation
                  support throughout the year.
                </span>
              </li>
            </ul>
            <div className="mt-8">
              <Link
                href="/about"
                className="inline-flex items-center gap-2 text-sm font-semibold text-purple-700 transition hover:text-purple-900 dark:text-purple-300 dark:hover:text-purple-200"
              >
                Learn more about our mission
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-black">
              <Compass className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              <h3 className="mt-4 text-lg font-semibold text-zinc-900 dark:text-white">
                Our Vision
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Cultivate an entrepreneurial mindset across MNNIT where ideas
                evolve into sustainable, technology-driven enterprises.
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-black">
              <Users className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              <h3 className="mt-4 text-lg font-semibold text-zinc-900 dark:text-white">
                Ecosystem Network
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Connect directly with alumni founders, domain mentors, and
                hiring startups aligned with your skills.
              </p>
            </div>
            <div className="rounded-2xl border border-purple-200 bg-gradient-to-br from-purple-50 via-white to-white p-6 dark:border-purple-900/40 dark:from-purple-950/30 dark:via-zinc-950 dark:to-black sm:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                Student Recruitment &amp; Engagement Portal
              </p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                Already a registered MNNIT student? Sign in to complete your
                profile, upload your resume, and check active openings.
              </p>
              <Link
                href="/sign-in"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-950 underline-offset-4 hover:underline dark:text-white"
              >
                Go to Student Sign In
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section data-home-reveal className="mx-auto max-w-7xl px-5 py-16 sm:px-7 sm:py-20 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
              What We Offer
            </p>
            <h2 className={styles.sectionTitle + " mt-2"}>
              Programs &amp; Initiatives
            </h2>
          </div>
          <Link
            href="/programs"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 transition hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
          >
            View all programs
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {CORE_PROGRAMS.map(({ title, tag, description, href, icon: Icon }) => (
            <Link
              key={title}
              href={href}
              className="group flex flex-col justify-between rounded-2xl border border-zinc-200 bg-zinc-50 p-6 transition-colors hover:border-violet-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-violet-800 dark:text-violet-300">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {tag}
                </div>
                <h3 className="mt-4 text-xl font-bold tracking-tight">{title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {description}
                </p>
              </div>
              <span className="mt-5 text-violet-800 group-hover:text-violet-600 dark:text-violet-300">
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-t border-zinc-200 bg-zinc-50/70 py-20 dark:border-zinc-900 dark:bg-zinc-950/60">
        <div data-home-reveal className="mx-auto max-w-7xl px-5 sm:px-7 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
              How It Works
            </p>
            <h2 className={styles.sectionTitle + " mt-2"}>
              From Campus Profile to Interview
            </h2>
            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
              A clear, three-step workflow built for MNNIT students.
            </p>
          </div>

          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {PORTAL_STEPS.map(({ title, description, step }) => (
              <li key={step} className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-black">
                <span className="text-sm font-bold tabular-nums text-violet-800 dark:text-violet-300">
                  {step}
                </span>
                <h3 className="mt-3 text-lg font-bold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section data-home-reveal className="mx-auto max-w-7xl px-5 py-16 sm:px-7 sm:py-20 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-purple-200 bg-gradient-to-r from-purple-50 via-white to-zinc-50 p-8 dark:border-purple-500/30 dark:from-purple-950/60 dark:via-zinc-950 dark:to-black sm:p-12">
          <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <h2 className={styles.sectionTitle}>
                Ready to join the EDCI MNNIT ecosystem?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-base">
                Create your student account to access upcoming opportunities,
                or get in touch with the EDC team for collaborations and
                enquiries.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/sign-up"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-zinc-900 px-5 text-sm font-semibold text-white transition hover:bg-zinc-700 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
              >
                Apply Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex h-11 items-center rounded-lg border border-zinc-300 px-5 text-sm font-semibold text-zinc-900 transition hover:border-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:text-white dark:hover:border-zinc-500 dark:hover:bg-zinc-900"
              >
                Contact Us
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
