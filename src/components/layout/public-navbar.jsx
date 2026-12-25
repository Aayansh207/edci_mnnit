"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton, useUser } from "@clerk/nextjs";
import { LogOut, X } from "lucide-react";
import ThemeToggle from "@/components/theme-toggle";
import { PUBLIC_NAV_LINKS } from "@/lib/public-nav";
import styles from "./public-navbar.module.css";
import ui from "./public.module.css";

export default function PublicNavbar() {
  const pathname = usePathname();
  const { isLoaded, isSignedIn } = useUser();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMobileMenu = () => setMobileMenuOpen(false);

  const isActive = (href) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <nav className={styles.floating}>
      <div className={styles.glass}>
        <div className={styles.bar}>
          <Link href="/" onClick={closeMobileMenu} className={styles.brand}>
            <svg className={styles.mark} viewBox="0 0 28 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 1 27 9v14l-13 8-13-8V9L14 1Zm0 0L1 16l13 15 13-15L14 1ZM1 9l26 14m0-14L1 23" />
            </svg>
            eDCI
          </Link>

          {/* Desktop Navigation Links */}
          <div className={styles.links}>
            {PUBLIC_NAV_LINKS.map((link) => {
              const active = isActive(link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className="transition-colors"
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          {/* Theme Toggle, Auth & Mobile Menu Toggle */}
          <div className={styles.actions}>
            <ThemeToggle />

            {isSignedIn ? (
              <div className={styles.auth}>
                <Link
                  href="/dashboard"
                  className="hidden items-center justify-center md:inline-flex"
                >
                  Dashboard
                </Link>
                <SignOutButton redirectUrl="/">
                  <button type="button" onClick={closeMobileMenu} className={styles.logout}>
                    <LogOut size={16} aria-hidden="true" />
                    Log out
                  </button>
                </SignOutButton>
              </div>
            ) : (
              <div className={styles.auth}>
                <Link
                  href="/sign-in"
                  className="inline-flex items-center justify-center transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/sign-up"
                  className="inline-flex items-center justify-center transition-colors"
                >
                  Apply Now
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="public-mobile-menu"
              className="inline-flex items-center justify-center transition-colors md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" aria-hidden="true">
                  <path d="M2 8h20M2 16h20" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div
          id="public-mobile-menu"
          className={`${styles.drawer} md:hidden`}
        >
          <div className="space-y-1">
            {PUBLIC_NAV_LINKS.map((link) => {
              const active = isActive(link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={closeMobileMenu}
                  aria-current={active ? "page" : undefined}
                  className="block rounded-lg px-3 py-2.5 text-base font-medium transition-colors"
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          <div className="mt-4 border-t border-[var(--public-edge)] pt-4">
            {!isLoaded ? (
              <div className="h-10 w-full rounded-full bg-[var(--public-edge)]" />
            ) : isSignedIn ? (
              <Link
                href="/dashboard"
                onClick={closeMobileMenu}
                className={`${ui.primary} w-full`}
              >
                Dashboard
              </Link>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Link
                  href="/sign-in"
                  onClick={closeMobileMenu}
                  className={ui.secondary}
                >
                  Sign In
                </Link>
                <Link
                  href="/sign-up"
                  onClick={closeMobileMenu}
                  className={ui.primary}
                >
                  Sign Up
                </Link>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </nav>
  );
}
