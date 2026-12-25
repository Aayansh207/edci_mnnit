"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  Files,
  GraduationCap,
  Home,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  X,
} from "lucide-react";
import { requestJson } from "@/lib/api-client";
import { NOTIFICATIONS_UPDATED_EVENT } from "@/features/student/notifications-utils";
import { ACADEMICS_PATH, studentSection } from "@/features/student/navigation";
import ThemeToggle from "@/components/theme-toggle";
import StudentLogout from "./student-logout";
import styles from "./student-shell.module.css";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/student/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/student/profile", label: "Profile", icon: User },
      { href: ACADEMICS_PATH, label: "Academics & Résumé", icon: GraduationCap },
    ],
  },
  {
    label: "Recruitment",
    items: [
      { href: "/student/openings", label: "Openings", icon: BriefcaseBusiness },
      { href: "/student/applications", label: "Applications", icon: Files },
      { href: "/student/interviews", label: "Interviews", icon: CalendarDays },
    ],
  },
];

const SIDEBAR_PREFERENCE = "edci.student.sidebar";

function CircuitLines() {
  return (
    <svg className={styles.traces} viewBox="0 0 500 180" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="student-trace" x1="0" x2="1">
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset="0.55" stopColor="currentColor" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <g stroke="url(#student-trace)">
        <path d="M0 108H107Q113 108 118 103L171 50Q176 45 182 45H283L345 -17" />
        <path d="M60 124H150L201 73H310L354 29H502" />
        <path d="M84 150H179L224 105H334L385 54H522" />
        <path d="M166 180L216 130H383L420 93H505" />
        <path d="M18 83H102L155 30H241L284 -13" />
      </g>
      <g fill="currentColor">
        <circle cx="171" cy="50" r="3" /><circle cx="354" cy="29" r="3" />
        <circle cx="334" cy="105" r="3" /><circle cx="418" cy="93" r="3" />
      </g>
    </svg>
  );
}

function Navigation({ current, user, close }) {
  const name = user?.fullName || user?.firstName || "Student";
  return (
    <div className={styles.navigation}>
      <div className="flex items-center gap-3 px-2">
        <svg width="30" height="34" viewBox="0 0 28 32" fill="none" stroke="currentColor"
          strokeWidth="1.6" strokeLinejoin="round" className={styles.brand} aria-hidden="true">
          <path d="M14 1 27 9v14l-13 8-13-8V9L14 1Zm0 0L1 16l13 15 13-15L14 1ZM1 9l26 14m0-14L1 23" />
        </svg>
        <div>
          <strong className="text-xl tracking-tight">eDCI</strong>
          <p className="text-xs text-slate-500">MNNIT Allahabad</p>
        </div>
        {close && (
          <button type="button" aria-label="Close navigation" onClick={close}
            className="ml-auto grid size-11 place-items-center rounded-lg hover:bg-white/10">
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </div>

      <nav aria-label="Student portal">
        {NAV_GROUPS.map(({ label, items }) => (
          <div key={label} className="mt-9">
            <p className={styles.groupLabel}>{label}</p>
            {items.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={close}
                aria-current={current === href ? "page" : undefined} className={styles.navLink}>
                <Icon size={18} aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <div className={styles.identity}>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-indigo-50 font-semibold text-indigo-700" aria-hidden="true">
          {name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="truncate text-xs text-slate-500">{user?.email}</p>
        </div>
      </div>
    </div>
  );
}

function MobileNavigation({ current, user, desktopToggle }) {
  const drawer = useRef(null);
  const trigger = useRef(null);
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

  useEffect(() => {
    close();
  }, [current]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Open navigation"
        aria-expanded={open}
        aria-controls="student-navigation"
        className={`${styles.control} flex lg:hidden`}
        onClick={() => {
          drawer.current.showModal();
          setOpen(true);
        }}
      >
        <Menu size={20} aria-hidden="true" />
      </button>
      <dialog
        ref={drawer}
        id="student-navigation"
        aria-label="Student navigation"
        className={styles.drawer}
        onClose={() => {
          setOpen(false);
          const target = trigger.current?.offsetWidth ? trigger : desktopToggle;
          target.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === drawer.current) close();
        }}
      >
        <Navigation current={current} user={user} close={close} />
      </dialog>
    </>
  );
}

function NotificationBell({ pathname, active }) {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // The notifications page publishes its own count, including mark-read updates.
    if (active) return;
    const controller = new AbortController();

    async function loadUnreadCount() {
      try {
        const res = await requestJson("v1/student/notifications?page=1&pageSize=1", {
          signal: controller.signal,
        });
        const nextCount = Number(res?.data?.unreadCount);
        if (!controller.signal.aborted && Number.isInteger(nextCount) && nextCount >= 0) {
          setUnreadCount(nextCount);
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }

    loadUnreadCount();
    return () => controller.abort();
  }, [active, pathname]);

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
    <Link
      href="/student/notifications"
      aria-label={unreadCount ? `Notifications (${unreadCount} unread)` : "Notifications"}
      aria-current={active ? "page" : undefined}
      className={`${styles.control} relative flex`}
    >
      <Bell size={19} aria-hidden="true" />
      {unreadCount > 0 && (
        <span aria-hidden="true" className="absolute -right-0.5 top-0 inline-flex min-w-[18px] justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-white">
          {badgeLabel}
        </span>
      )}
    </Link>
  );
}

export default function StudentShell({ user, children }) {
  const pathname = usePathname();
  const current = studentSection(pathname);
  const label = NAV_GROUPS.flatMap((group) => group.items).find((item) => item.href === current)?.label;
  const [collapsed, setCollapsed] = useState(false);
  const desktopToggle = useRef(null);
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(SIDEBAR_PREFERENCE) === "collapsed");
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }, []);

  function toggleSidebar() {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem(SIDEBAR_PREFERENCE, collapsed ? "expanded" : "collapsed");
    } catch {
      // The control still works in memory.
    }
  }

  return (
    <div className={styles.shell} data-collapsed={collapsed}>
      <a href="#student-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3">
        Skip to content
      </a>
      <aside id="student-sidebar" className={styles.sidebar}>
        <Navigation current={current} user={user} />
      </aside>

      <header className={styles.header}>
        <button
          ref={desktopToggle}
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          aria-controls="student-sidebar"
          onClick={toggleSidebar}
          className={`${styles.control} hidden lg:flex`}
        >
          <ToggleIcon size={19} aria-hidden="true" />
        </button>
        <MobileNavigation current={current} user={user} desktopToggle={desktopToggle} />
        <div className="hidden items-center gap-2 text-sm text-slate-500 md:flex">
          Student portal <ChevronRight size={14} aria-hidden="true" />
          <span className="font-medium text-slate-900">{label || "Notifications"}</span>
        </div>
        <span className="text-base font-bold tracking-tight md:hidden">eDCI</span>

        <div className="ml-auto flex items-center gap-0.5 md:gap-2">
          <Link href="/" aria-label="Home" title="Home" className={`${styles.control} flex gap-2 sm:px-3`}>
            <Home size={17} aria-hidden="true" />
            <span className="hidden sm:inline">Home</span>
          </Link>
          <ThemeToggle />
          <NotificationBell pathname={pathname} active={current === "/student/notifications"} />
          <span className="mx-1 hidden h-5 border-l border-slate-200 sm:block" aria-hidden="true" />
          <StudentLogout />
        </div>
      </header>

      <main id="student-main" tabIndex={-1} className={styles.main}>
        <CircuitLines />
        {children}
      </main>
    </div>
  );
}

