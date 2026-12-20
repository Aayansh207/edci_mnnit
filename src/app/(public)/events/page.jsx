import Link from "next/link";
import { ArrowRight, CalendarDays, Compass, Mic2, Wrench } from "lucide-react";

export const metadata = {
  title: "Events | eDCI MNNIT",
  description:
    "Stay updated on workshops, founder talks, demo sessions, and campus hiring drives organized by eDCI at IIHMF, MNNIT Allahabad.",
};

const EVENT_FORMATS = [
  {
    id: "workshops",
    title: "Builder Workshops",
    tag: "Hands-on",
    description:
      "Practical sessions covering product discovery, prototyping, pitching, and startup engineering workflows.",
    icon: Wrench,
  },
  {
    id: "founder-talks",
    title: "Founder Conversations",
    tag: "Talks",
    description:
      "Candid discussions with MNNIT alumni, incubated founders, and operators sharing lessons from the field.",
    icon: Mic2,
  },
  {
    id: "demo-days",
    title: "Demo & Pitch Sessions",
    tag: "Showcase",
    description:
      "Opportunities for campus teams to present prototypes, receive mentor feedback, and meet collaborators.",
    icon: Compass,
  },
];

export default function EventsPage() {
  return (
    <div className="bg-white text-zinc-900 dark:bg-black dark:text-white">
      <section className="relative overflow-hidden border-b border-zinc-200 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-100/70 via-white to-white dark:border-zinc-900 dark:from-purple-950/35 dark:via-black dark:to-black">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300">
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Campus Calendar</span>
          </div>

          <h1 className="mt-6 max-w-3xl text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-5xl">
            Events &amp; sessions across the semester.
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-lg">
            From skill-building workshops to founder talks and Talent Bridge
            hiring drives, eDCI brings the MNNIT startup ecosystem together on
            campus.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
            What We Host
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Core event formats
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {EVENT_FORMATS.map((format) => {
            const Icon = format.icon;

            return (
              <div
                key={format.id}
                className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 transition hover:border-purple-500/40 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300">
                    {format.tag}
                  </span>
                  <Icon className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                </div>

                <h3 className="mt-5 text-xl font-semibold text-zinc-900 dark:text-white">
                  {format.title}
                </h3>

                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {format.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-14 rounded-2xl border border-zinc-200 bg-gradient-to-br from-purple-50 via-white to-white p-8 dark:border-zinc-800 dark:from-purple-950/30 dark:via-zinc-950 dark:to-black">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-purple-700 dark:text-purple-300">
                Schedule Updates
              </p>
              <h2 className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
                Looking for the next campus session?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                Upcoming dates and registration links are announced on Instagram
                at <strong className="text-zinc-900 dark:text-white">@edci_mnnit</strong>{" "}
                and shared inside the student portal for Talent Bridge drives.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/sign-up"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-zinc-900 px-5 text-sm font-semibold text-white transition hover:bg-zinc-700 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
              >
                Join Portal
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-zinc-300 px-5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-white dark:hover:bg-zinc-900"
              >
                Contact Team
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
