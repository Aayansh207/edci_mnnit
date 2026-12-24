"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import SplitText from "@/components/SplitText";
import ui from "./public.module.css";

export default function PublicFooter() {
  const pathname = usePathname();
  const currentYear = new Date().getFullYear();

  return (
    <footer className={`${ui.band} border-t pb-8 pt-16`}>
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4 lg:gap-12">
          {/* Brand & Mission */}
          <div className="col-span-1 md:col-span-2">
            <SplitText
              key={pathname}
              text="EDCI Enterprise Hub"
              className="align-top text-2xl font-bold tracking-tight"
              textAlign="left"
              delay={30}
              rootMargin="-10px"
            />
            <p className={`${ui.muted} mt-4 max-w-sm text-sm leading-relaxed`}>
              Empowering student innovation and startup incubation. Providing
              the resources, mentorship, and network to turn campus ideas into
              scalable enterprises.
            </p>
          </div>

          {/* Platform Links */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider">
              Platform
            </h3>
            <ul className="mt-4 space-y-3">
              <li>
                <Link
                  href="/about"
                  className="text-sm text-[var(--public-muted)] transition-colors hover:text-[var(--public-accent)]"
                >
                  About Us
                </Link>
              </li>
              <li>
                <Link
                  href="/programs"
                  className="text-sm text-[var(--public-muted)] transition-colors hover:text-[var(--public-accent)]"
                >
                  Incubation Programs
                </Link>
              </li>
              <li>
                <Link
                  href="/events"
                  className="text-sm text-[var(--public-muted)] transition-colors hover:text-[var(--public-accent)]"
                >
                  Events Calendar
                </Link>
              </li>
            </ul>
          </div>

          {/* Connect Links */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider">
              Connect
            </h3>
            <ul className="mt-4 space-y-3">
              <li>
                <Link
                  href="/contact"
                  className="text-sm text-[var(--public-muted)] transition-colors hover:text-[var(--public-accent)]"
                >
                  Contact &amp; Enquiries
                </Link>
              </li>
              <li>
                <Link
                  href="/sign-in"
                  className="text-sm text-[var(--public-muted)] transition-colors hover:text-[var(--public-accent)]"
                >
                  Portal Login
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="mt-16 flex flex-col items-center justify-between border-t border-[var(--public-edge)] pt-8 sm:flex-row">
          <p className="text-sm text-[var(--public-muted)]">
            &copy; {currentYear} EDCI at MNNIT. All rights reserved.
          </p>
          <div className="mt-4 flex space-x-6 sm:mt-0">
            <span className="text-sm text-[var(--public-muted)]">
              Designed for modern incubation
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
