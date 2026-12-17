"use client";

import Link from "next/link";
import SplitText from "@/components/SplitText";

export default function PublicFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="relative overflow-hidden border-t border-zinc-200 bg-zinc-50 pt-16 pb-8 dark:border-purple-900/40 dark:bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] dark:from-purple-950/20 dark:via-black dark:to-black">
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4 lg:gap-12">
          {/* Brand & Mission with SplitText Animation */}
          <div className="col-span-1 md:col-span-2">
            <div className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
              <SplitText
                text="EDCI Enterprise Hub"
                className="inline-block"
                delay={30}
                animationFrom={{
                  opacity: 0,
                  transform: "translate3d(0,30px,0)",
                }}
                animationTo={{ opacity: 1, transform: "translate3d(0,0,0)" }}
                easing="easeOutCubic"
                threshold={0.1}
                rootMargin="-10px"
              />
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-600 dark:text-purple-200/60">
              Empowering student innovation and startup incubation. Providing
              the resources, mentorship, and network to turn campus ideas into
              scalable enterprises.
            </p>
          </div>

          {/* Platform Links */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-900 dark:text-purple-100">
              Platform
            </h3>
            <ul className="mt-4 space-y-3">
              <li>
                <Link
                  href="/about"
                  className="text-sm text-zinc-600 transition-colors hover:text-purple-700 dark:text-purple-200/60 dark:hover:text-purple-300"
                >
                  About Us
                </Link>
              </li>
              <li>
                <Link
                  href="/programs"
                  className="text-sm text-zinc-600 transition-colors hover:text-purple-700 dark:text-purple-200/60 dark:hover:text-purple-300"
                >
                  Incubation Programs
                </Link>
              </li>
              <li>
                <Link
                  href="/events"
                  className="text-sm text-zinc-600 transition-colors hover:text-purple-700 dark:text-purple-200/60 dark:hover:text-purple-300"
                >
                  Events Calendar
                </Link>
              </li>
            </ul>
          </div>

          {/* Connect Links */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-900 dark:text-purple-100">
              Connect
            </h3>
            <ul className="mt-4 space-y-3">
              <li>
                <Link
                  href="/contact"
                  className="text-sm text-zinc-600 transition-colors hover:text-purple-700 dark:text-purple-200/60 dark:hover:text-purple-300"
                >
                  Contact &amp; Enquiries
                </Link>
              </li>
              <li>
                <Link
                  href="/sign-in"
                  className="text-sm text-zinc-600 transition-colors hover:text-purple-700 dark:text-purple-200/60 dark:hover:text-purple-300"
                >
                  Portal Login
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="mt-16 flex flex-col items-center justify-between border-t border-zinc-200 pt-8 dark:border-purple-900/30 sm:flex-row">
          <p className="text-sm text-zinc-500 dark:text-purple-200/50">
            &copy; {currentYear} EDCI at MNNIT. All rights reserved.
          </p>
          <div className="mt-4 flex space-x-6 sm:mt-0">
            <span className="text-sm text-zinc-500 dark:text-purple-200/50">
              Designed for modern incubation
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
