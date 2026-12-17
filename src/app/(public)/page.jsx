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
  Sparkles,
  Users,
} from "lucide-react";
import SplitText from "@/components/SplitText";
import GradientWaves from "@/components/GradientWaves";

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
    <div className="overflow-x-hidden bg-white text-zinc-900 dark:bg-black dark:text-white">
      {/* 1. Hero Section (Preserves GradientWaves + SplitText) */}
      <section className="relative flex min-h-[88vh] items-center justify-center overflow-hidden border-b border-zinc-200 dark:border-zinc-900">
        <div className="absolute inset-0 z-0">
          <GradientWaves
            horizonColor="#5227FF"
            waveColor="#FF9FFC"
            crestColor="#FFFFFF"
            speed={0.4}
            amplitude={2.5}
            relief={1}
            lightAngle={120}
            mouseInteraction
            swellOnClick
            lightMode={false}
            waveScale={0.6}
            waveRatio={0.9}
            swell={35}
            turbulence={20}
            tilt={64}
            zoom={1}
            height={5.5}
            fogDepth={15}
            sheen={0}
            brightness={1}
            opacity={1}
            grain={0.2}
            quality="medium"
            intro
            parallaxStrength={0.5}
            mouseStrength={0.6}
            paused={false}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-white/80 via-white/60 to-white dark:from-black/55 dark:via-black/35 dark:to-black" />
        </div>

        <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-4 py-24 text-center sm:px-6 lg:px-8">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-white/80 px-4 py-1.5 text-xs font-medium tracking-wide text-purple-800 backdrop-blur-md dark:border-purple-400/30 dark:bg-black/60 dark:text-purple-200">
            <Sparkles className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
            <span>EDC &amp; Innovation Hub • MNNIT Allahabad</span>
          </div>

          <SplitText
            text="Empowering Innovation & Entrepreneurship at MNNIT"
            className="max-w-4xl text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-6xl"
            delay={35}
          />

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-zinc-700 dark:text-zinc-300 sm:text-lg">
            The unified campus portal for MNNIT students, startup incubatees,
            mentors, and industry partners to collaborate, recruit, and build
            high-impact ventures.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/sign-up"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-zinc-900 px-6 text-sm font-semibold text-white shadow-lg transition hover:bg-zinc-700 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/programs"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-zinc-300 bg-white/80 px-6 text-sm font-semibold text-zinc-900 backdrop-blur-md transition hover:border-purple-500/60 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-black/60 dark:text-white dark:hover:border-purple-400/60 dark:hover:bg-zinc-900"
            >
              Explore Programs
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Institutional Pillars - Left to Right Marquee */}
      <section className="relative z-10 mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
          <div className="animate-marquee-ltr py-2">
            {[...ECOSYSTEM_PILLARS, ...ECOSYSTEM_PILLARS].map((item, index) => {
              const Icon = item.icon;
              return (
                <div
                  key={`${item.label}-${index}`}
                  className="mr-5 w-[280px] shrink-0 rounded-2xl border border-zinc-200 bg-zinc-50 p-6 transition hover:border-purple-500/50 dark:border-zinc-800/90 dark:bg-zinc-950/90 dark:hover:border-purple-500/40 sm:w-[310px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {item.label}
                    </span>
                    <Icon className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                  </div>
                  <p className="mt-3 text-xl font-bold text-zinc-900 dark:text-white">
                    {item.value}
                  </p>
                  <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. About / Who We Are Section */}
      <section className="border-y border-zinc-200 bg-zinc-50/70 py-20 dark:border-zinc-900 dark:bg-zinc-950/50">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
              About EDCI MNNIT
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-4xl">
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

      {/* 4. Flagship Programs & Initiatives - Right to Left Marquee */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
              What We Offer
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-4xl">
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

        <div className="mt-10 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
          <div className="animate-marquee-rtl py-2">
            {[...CORE_PROGRAMS, ...CORE_PROGRAMS].map((program, index) => {
              const Icon = program.icon;
              return (
                <Link
                  key={`${program.title}-${index}`}
                  href={program.href}
                  className="group mr-6 flex w-[320px] shrink-0 flex-col justify-between rounded-2xl border border-zinc-200 bg-zinc-50 p-7 transition hover:-translate-y-0.5 hover:border-purple-500/50 dark:border-zinc-800 dark:bg-zinc-950 sm:w-[370px]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                        {program.tag}
                      </span>
                    </div>
                    <h3 className="mt-5 text-xl font-semibold text-zinc-900 group-hover:text-purple-700 dark:text-white dark:group-hover:text-purple-200">
                      {program.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {program.description}
                    </p>
                  </div>

                  <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-purple-700 dark:text-purple-300">
                    Explore
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. How the Student Portal Works - Left to Right Marquee */}
      <section className="border-t border-zinc-200 bg-zinc-50/70 py-20 dark:border-zinc-900 dark:bg-zinc-950/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
              How It Works
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-4xl">
              From Campus Profile to Interview
            </h2>
            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
              A clear, three-step workflow built for MNNIT students.
            </p>
          </div>

          <div className="mt-12 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
            <div className="animate-marquee-ltr py-2">
              {[...PORTAL_STEPS, ...PORTAL_STEPS].map((item, index) => (
                <div
                  key={`${item.step}-${index}`}
                  className="mr-6 w-[300px] shrink-0 rounded-2xl border border-zinc-200 bg-white p-7 transition hover:border-purple-500/40 dark:border-zinc-800 dark:bg-black sm:w-[360px]"
                >
                  <span className="text-sm font-bold tracking-widest text-purple-600 dark:text-purple-400">
                    {item.step}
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
          </div>
        </div>
      </section>

      {/* 6. Final CTA Banner */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-purple-200 bg-gradient-to-r from-purple-50 via-white to-zinc-50 p-8 dark:border-purple-500/30 dark:from-purple-950/60 dark:via-zinc-950 dark:to-black sm:p-12">
          <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-3xl">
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
