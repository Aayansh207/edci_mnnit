import Link from "next/link";
import { ArrowRight, Building2, Mail, Phone } from "lucide-react";

function InstagramIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export const metadata = {
  title: "Contact | eDCI MNNIT",
  description:
    "Get in touch with eDCI at IIHMF, MNNIT Allahabad for Startup Talent Bridge, incubation, or collaboration enquiries.",
};

const CONTACT_CHANNELS = [
  {
    id: "email",
    label: "Email",
    value: "edci@iihmf.in",
    description: "Best for Talent Bridge, startup, and partnership enquiries.",
    href: "mailto:edci@iihmf.in",
    icon: Mail,
  },
  {
    id: "instagram",
    label: "Instagram",
    value: "@edci_mnnit",
    description: "Follow campus announcements, event dates, and updates.",
    href: "https://instagram.com/edci_mnnit",
    external: true,
    icon: InstagramIcon,
  },
  {
    id: "office",
    label: "Campus Hub",
    value: "IIHMF, MNNIT Allahabad",
    description: "Entrepreneurial Development Cell at MNNIT Allahabad.",
    icon: Building2,
  },
];

const DIRECT_CONTACTS = [
  {
    id: "shreyansh-jain",
    name: "Shreyansh Jain",
    phone: "+91 90391 73269",
    href: "tel:+919039173269",
  },
  {
    id: "anuj",
    name: "Anuj",
    phone: "+91 92366 17745",
    href: "tel:+919236617745",
  },
];

export default function ContactPage() {
  return (
    <div className="bg-white text-zinc-900 dark:bg-black dark:text-white">
      <section className="relative overflow-hidden border-b border-zinc-200 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-100/70 via-white to-white dark:border-zinc-900 dark:from-purple-950/35 dark:via-black dark:to-black">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-purple-800 dark:border-purple-400/30 dark:bg-purple-400/10 dark:text-purple-300">
            <span>Get in Touch</span>
          </div>

          <h1 className="mt-6 max-w-3xl text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-5xl">
            Contact eDCI at MNNIT Allahabad.
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-lg">
            Have a question about the Startup Talent Bridge, student
            applications, or startup incubation at IIHMF? Reach out through any
            of the channels below.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {CONTACT_CHANNELS.map((channel) => {
            const Icon = channel.icon;

            return (
              <div
                key={channel.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-zinc-50 p-6 transition hover:border-purple-500/40 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-purple-500/10 text-purple-700 dark:bg-purple-400/10 dark:text-purple-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                    {channel.label}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold text-zinc-900 dark:text-white">
                    {channel.value}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {channel.description}
                  </p>
                </div>

                {channel.href ? (
                  <div className="mt-6">
                    <a
                      href={channel.href}
                      target={channel.external ? "_blank" : undefined}
                      rel={channel.external ? "noopener noreferrer" : undefined}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-purple-700 hover:text-purple-900 dark:text-purple-300 dark:hover:text-purple-200"
                    >
                      {channel.external ? "Open profile" : "Send email"}
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="mt-10">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
            Phone Contacts
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
            {DIRECT_CONTACTS.map((person) => (
              <div
                key={person.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-zinc-50 p-6 transition hover:border-purple-500/40 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div className="flex items-start gap-4">
                  <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-purple-700 dark:bg-purple-400/10 dark:text-purple-300">
                    <Phone className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-lg font-semibold text-zinc-900 dark:text-white">
                      {person.name}
                    </p>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      {person.phone}
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <a
                    href={person.href}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-purple-700 hover:text-purple-900 dark:text-purple-300 dark:hover:text-purple-200"
                  >
                    Call now
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-50 via-white to-white p-8 dark:border-amber-400/30 dark:from-amber-500/10 dark:via-zinc-950 dark:to-black">
          <h2 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Already an MNNIT student?
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
            Create your portal account to complete your profile, upload your
            résumé, and apply directly to open roles from incubated and partner
            startups.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/sign-up"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-zinc-900 px-6 text-sm font-semibold text-white transition hover:bg-zinc-700 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
            >
              Apply Now
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/programs"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-zinc-300 px-6 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-white dark:hover:bg-zinc-900"
            >
              View Programs
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
