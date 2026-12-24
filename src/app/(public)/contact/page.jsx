import Link from "next/link";
import ui from "@/components/layout/public.module.css";
import PublicPageHeader from "../public-page-header";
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
    <div className={ui.innerPage}>
      <PublicPageHeader
        variant="contact"
        label="Get in Touch"
        title="Contact eDCI at"
        accent="MNNIT Allahabad."
      >
        Have a question about the Startup Talent Bridge, student
        applications, or startup incubation at IIHMF? Reach out through any
        of the channels below.
      </PublicPageHeader>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {CONTACT_CHANNELS.map((channel) => {
            const Icon = channel.icon;

            return (
              <div
                key={channel.id}
                data-public-reveal="card"
                className={`${ui.card} flex flex-col justify-between p-6`}
              >
                <div>
                  <div className={`${ui.icon} inline-flex h-10 w-10 items-center justify-center rounded-lg`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <p className={`${ui.accent} mt-5 text-xs font-semibold uppercase tracking-widest`}>
                    {channel.label}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">
                    {channel.value}
                  </h2>
                  <p className={`${ui.muted} mt-2 text-sm leading-relaxed`}>
                    {channel.description}
                  </p>
                </div>

                {channel.href ? (
                  <div className="mt-6">
                    <a
                      href={channel.href}
                      target={channel.external ? "_blank" : undefined}
                      rel={channel.external ? "noopener noreferrer" : undefined}
                      className={`${ui.link} inline-flex items-center gap-1.5 text-sm font-semibold`}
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
          <h2 data-public-reveal="section" className={`${ui.accent} text-xs font-semibold uppercase tracking-widest`}>
            Phone Contacts
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
            {DIRECT_CONTACTS.map((person) => (
              <div
                key={person.id}
                data-public-reveal="card"
                className={`${ui.card} flex flex-col justify-between p-6`}
              >
                <div className="flex items-start gap-4">
                  <div className={`${ui.icon} inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg`}>
                    <Phone className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-lg font-semibold">
                      {person.name}
                    </p>
                    <p className={`${ui.muted} mt-1 text-sm`}>
                      {person.phone}
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <a
                    href={person.href}
                    className={`${ui.link} inline-flex items-center gap-1.5 text-sm font-semibold`}
                  >
                    Call now
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div data-public-reveal="card" className={`${ui.callout} mt-14 p-8`}>
          <h2 className="text-2xl font-bold">
            Already an MNNIT student?
          </h2>
          <p className={`${ui.muted} mt-2 max-w-2xl text-sm leading-relaxed`}>
            Create your portal account to complete your profile, upload your
            résumé, and apply directly to open roles from incubated and partner
            startups.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/sign-up"
              className={ui.primary}
            >
              Apply Now
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/programs"
              className={ui.secondary}
            >
              View Programs
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
