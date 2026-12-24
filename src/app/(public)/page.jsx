import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  Rocket,
  Users,
} from "lucide-react";
import HomeHeroArt from "./home-hero-art";
import ui from "@/components/layout/public.module.css";
import styles from "./home.module.css";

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
    <div id="public-home">
      <section aria-labelledby="home-heading" className={styles.hero}>
        <div className={styles.heroInner}>
          <p className={ui.badge}>
            <span>
              Entrepreneurship Development Cell{" "}
              <span className={styles.institute}>· MNNIT Allahabad</span>
            </span>
          </p>
          <h1 id="home-heading" className={styles.heroTitle}>
            Innovation and<br />
            entrepreneurship{" "}
            <span className={ui.titleAccent}>at MNNIT</span>
          </h1>
          <p className={styles.heroIntro}>
            <span className={styles.desktopIntro}>
              Explore campus recruitment opportunities, get support for a startup, and<br />
              connect with mentors and industry partners at MNNIT Allahabad.
            </span>
            <span className={styles.mobileIntro}>
              Explore campus openings, get startup support and connect with mentors at MNNIT Allahabad.
            </span>
          </p>
          <div className={styles.heroActions}>
            <Link href="/sign-up" className={ui.primary}>
              Get Started
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/programs" className={ui.secondary}>Explore Programs</Link>
          </div>
        </div>

        <HomeHeroArt />
      </section>

      <section className={`${ui.band} border-y py-20`}>
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 sm:px-7 lg:grid-cols-2 lg:px-8">
          <div>
            <div data-public-reveal="section">
              <p className={`${ui.accent} text-xs font-semibold uppercase tracking-widest`}>
                About EDCI MNNIT
              </p>
              <h2 className={ui.sectionTitle + " mt-3"}>
                Bridging Campus Talent with Real-World Ventures
              </h2>
            </div>
            <p data-public-reveal="section" className={`${ui.muted} mt-5 text-base leading-relaxed`}>
              Modelled after premier institute innovation ecosystems, EDCI at
              MNNIT Allahabad brings together student builders, early-stage
              startups, alumni mentors, and recruiters under a single structured
              digital platform.
            </p>
            <ul data-public-reveal="section" className={`${styles.cardCopy} ${ui.muted} mt-6 space-y-3`}>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className={`${ui.accent} mt-0.5 h-4 w-4 shrink-0`} />
                <span>
                  Centralized academic profiles, resume management, and
                  transparent eligibility verification.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className={`${ui.accent} mt-0.5 h-4 w-4 shrink-0`} />
                <span>
                  Curated internship and full-time roles vetted by the EDC
                  administrative team.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className={`${ui.accent} mt-0.5 h-4 w-4 shrink-0`} />
                <span>
                  Hands-on workshops, speaker sessions, and startup incubation
                  support throughout the year.
                </span>
              </li>
            </ul>
            <div data-public-reveal="section" className="mt-8">
              <Link
                href="/about"
                className={`${ui.link} inline-flex items-center gap-2 text-sm font-semibold`}
              >
                Learn more about our mission
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div data-public-reveal="card" className={`${ui.card} p-6`}>
              <Compass className={`${ui.accent} h-6 w-6`} />
              <h3 className="mt-4 text-lg">
                Our Vision
              </h3>
              <p className={`${styles.cardCopy} ${ui.muted} mt-2`}>
                Cultivate an entrepreneurial mindset across MNNIT where ideas
                evolve into sustainable, technology-driven enterprises.
              </p>
            </div>
            <div data-public-reveal="card" className={`${ui.card} p-6`}>
              <Users className={`${ui.accent} h-6 w-6`} />
              <h3 className="mt-4 text-lg">
                Ecosystem Network
              </h3>
              <p className={`${styles.cardCopy} ${ui.muted} mt-2`}>
                Connect directly with alumni founders, domain mentors, and
                hiring startups aligned with your skills.
              </p>
            </div>
            <div data-public-reveal="card" className={`${ui.callout} p-6 sm:col-span-2`}>
              <p className={`${ui.accent} text-xs font-semibold uppercase tracking-wider`}>
                Student Recruitment &amp; Engagement Portal
              </p>
              <p className={`${styles.cardCopy} ${ui.muted} mt-2`}>
                Already a registered MNNIT student? Sign in to complete your
                profile, upload your resume, and check active openings.
              </p>
              <Link
                href="/sign-in"
                className={`${ui.link} mt-4 inline-flex items-center gap-1.5 text-sm font-medium`}
              >
                Go to Student Sign In
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-7 sm:py-20 lg:px-8">
        <div data-public-reveal="section" className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className={`${ui.accent} text-xs font-semibold uppercase tracking-widest`}>
              What We Offer
            </p>
            <h2 className={ui.sectionTitle + " mt-2"}>
              Programs &amp; Initiatives
            </h2>
          </div>
          <Link
            href="/programs"
            className={`${ui.link} inline-flex items-center gap-1.5 text-sm font-medium`}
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
              data-public-reveal="card"
              className={`${ui.card} group flex flex-col justify-between p-6`}
            >
              <div>
                <div className={`${ui.accent} flex items-center gap-2 text-sm font-semibold`}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {tag}
                </div>
                <h3 className="mt-4 text-xl">{title}</h3>
                <p className={`${styles.cardCopy} ${ui.muted} mt-3`}>
                  {description}
                </p>
              </div>
              <span className={`${ui.accent} mt-5 group-hover:translate-x-1 transition-transform motion-reduce:transition-none`}>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className={`${ui.band} border-t py-20`}>
        <div className="mx-auto max-w-7xl px-5 sm:px-7 lg:px-8">
          <div data-public-reveal="section" className="max-w-2xl">
            <p className={`${ui.accent} text-xs font-semibold uppercase tracking-widest`}>
              How It Works
            </p>
            <h2 className={ui.sectionTitle + " mt-2"}>
              From Campus Profile to Interview
            </h2>
            <p className={`${ui.muted} mt-3 text-sm sm:text-base`}>
              A clear, three-step workflow built for MNNIT students.
            </p>
          </div>

          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {PORTAL_STEPS.map(({ title, description, step }) => (
              <li key={step} data-public-reveal="card" className={`${ui.card} p-6`}>
                <span className={`${ui.accent} text-sm font-bold tabular-nums`}>
                  {step}
                </span>
                <h3 className="mt-3 text-lg">{title}</h3>
                <p className={`${styles.cardCopy} ${ui.muted} mt-2`}>
                  {description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section data-public-reveal="section" className="mx-auto max-w-7xl px-5 py-16 sm:px-7 sm:py-20 lg:px-8">
        <div className={`${ui.callout} p-8 sm:p-12`}>
          <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <h2 className={ui.sectionTitle}>
                Ready to join the EDCI MNNIT ecosystem?
              </h2>
              <p className={`${ui.muted} mt-3 text-sm leading-relaxed sm:text-base`}>
                Create your student account to access upcoming opportunities,
                or get in touch with the EDC team for collaborations and
                enquiries.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/sign-up"
                className={ui.primary}
              >
                Apply Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className={ui.secondary}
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
