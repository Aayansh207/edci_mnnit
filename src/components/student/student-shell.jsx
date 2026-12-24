"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import {
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  Files,
  FileText,
  GraduationCap,
  Home,
  Layers,
  LayoutDashboard,
  Menu,
  User,
  X,
} from "lucide-react";
import { requestJson } from "@/lib/api-client";
import { NOTIFICATIONS_UPDATED_EVENT } from "@/features/student/notifications-utils";

const NAV_ITEMS = [
  { slug: "dashboard", href: "/student/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { slug: "profile", href: "/student/profile", label: "Profile", icon: User },
  { slug: "academics", href: "/student/academics", label: "Academics", icon: GraduationCap },
  { slug: "resumes", href: "/student/resumes", label: "Resumes", icon: FileText },
  { slug: "openings", href: "/student/openings", label: "Openings", icon: BriefcaseBusiness },
  { slug: "applications", href: "/student/applications", label: "Applications", icon: Files },
  { slug: "interviews", href: "/student/interviews", label: "Interviews", icon: CalendarDays },
  { slug: "notifications", href: "/student/notifications", label: "Notifications", icon: Bell },
];

function Sidebar({ current }) {
  const drawer = useRef(null);
  const [open, setOpen] = useState(false);

  function close() {
    drawer.current?.close();
  }

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    function onResize() {
      if (desktop.matches) close();
    }
    desktop.addEventListener("change", onResize);
    return () => desktop.removeEventListener("change", onResize);
  }, []);

  const links = (
    <>
      <div className="flex items-center gap-3 px-3">
        <span className="rounded-xl bg-indigo-500 p-2 text-white">
          <Layers size={23} />
        </span>
        <div>
          <strong className="text-xl tracking-wide text-white">eDCI</strong>
          <p className="text-xs text-slate-300">MNNIT Allahabad</p>
        </div>
        <button
          type="button"
          aria-label="Close navigation"
          className="ml-auto grid size-10 place-items-center text-white lg:hidden"
          onClick={close}
        >
          <X />
        </button>
      </div>

      <nav className="mt-12 space-y-1.5" aria-label="Student portal">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = current === item.slug;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={close}
              aria-current={active ? "page" : undefined}
              className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 aria-[current=page]:bg-indigo-600 aria-[current=page]:text-white"
            >
              <Icon size={19} aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-white/10 pt-4">
        <Link
          href="/"
          onClick={close}
          className="flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <Home size={18} aria-hidden="true" />
          eDCI Home
        </Link>
        <div className="mt-3 px-4 text-xs text-slate-400">
          <p className="font-medium text-slate-200">Student Portal</p>
          <p className="mt-1">eDCI Recruitment Hub</p>
        </div>
      </div>
    </>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-auto bg-[#14182f] px-4 py-6 text-white lg:flex">
        {links}
      </aside>

      <button
        type="button"
        aria-label="Open navigation"
        aria-expanded={open}
        aria-controls="student-navigation"
        className="grid size-10 shrink-0 place-items-center text-slate-700 lg:hidden"
        onClick={() => {
          drawer.current?.showModal();
          setOpen(true);
        }}
      >
        <Menu />
      </button>

      <dialog
        id="student-navigation"
        aria-label="Student navigation"
        ref={drawer}
        onClose={() => setOpen(false)}
        className="m-0 h-dvh max-h-none w-64 bg-[#14182f] p-0 text-white backdrop:bg-slate-950/40"
        onClick={(event) => {
          if (event.target === drawer.current) close();
        }}
      >
        <div className="flex min-h-full flex-col px-4 py-6">{links}</div>
      </dialog>
    </>
  );
}

export default function StudentShell({ user, children }) {
  const pathname = usePathname();
  const current = pathname.split("/")[2] || "dashboard";
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadUnreadCount() {
      try {
        const res = await requestJson("v1/student/notifications?page=1&pageSize=1", {
          signal: controller.signal,
        });
        const nextCount = Number(res?.data?.unreadCount);
        if (Number.isInteger(nextCount) && nextCount >= 0) {
          setUnreadCount(nextCount);
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }

    loadUnreadCount();
    return () => controller.abort();
  }, [pathname]);

  useEffect(() => {
    function handleNotificationsUpdated(event) {
      const nextCount = Number(event?.detail?.unreadCount);
      if (Number.isInteger(nextCount) && nextCount >= 0) {
        setUnreadCount(nextCount);
      }
    }

    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleNotificationsUpdated);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleNotificationsUpdated);
    };
  }, []);

  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div className="min-h-screen bg-[#f6f7fb] font-sans text-slate-900">
      <a
        href="#student-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3"
      >
        Skip to content
      </a>

      <div className="lg:ml-60">
        <header className="flex min-h-[76px] items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-8">
          <Sidebar current={current} />

          <div className="hidden items-center gap-2 text-sm text-slate-500 sm:flex">
            Student <ChevronRight size={15} />
            <span className="capitalize text-slate-900">{current}</span>
          </div>

          <div className="ml-auto flex items-center gap-4">
            <Link
              href="/student/notifications"
              aria-label={
                unreadCount > 0
                  ? `Notifications (${unreadCount} unread)`
                  : "Notifications"
              }
              className="relative grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <Bell size={17} />
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold leading-5 text-white ring-2 ring-white"
                >
                  {badgeLabel}
                </span>
              )}
            </Link>

            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-900">
                {user?.fullName || user?.firstName || "Student"}
              </p>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>

            <UserButton afterSignOutUrl="/sign-in" />
          </div>
        </header>

        <main id="student-main" className="mx-auto max-w-6xl p-4 sm:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

