"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, useRef } from "react";
import { UserButton, useAuth } from "@clerk/nextjs";
import {
  LayoutDashboard,
  GraduationCap,
  History,
  Menu,
  X,
  ChevronRight,
  Layers,
  FlaskConical,
  CalendarDays,
  Files,
  BriefcaseBusiness,
  Building2,
} from "lucide-react";
import { useWorkspaceData } from "./use-workspace-data";
import { PreviewControls } from "./preview-controls";
import {
  EmptyState,
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import { STAFF_ROLES } from "@/constants/roles";
import { permissionsFor } from "./permissions";
import "./workspace.css";

const roleKey = "edci:preview-role";

const AdminContext = createContext(null);
export const useAdmin = () => useContext(AdminContext);
const sections = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["students", "Students", GraduationCap],
  ["companies", "Companies", Building2],
  ["openings", "Openings", BriefcaseBusiness],
  ["applications", "Applications", Files],
  ["interviews", "Interviews", CalendarDays],
  ["audit-logs", "Audit log", History],
];

function Account() {
  const { isLoaded, isSignedIn } = useAuth();
  useEffect(() => {
    if (isLoaded && !isSignedIn) window.location.replace("/sign-in");
  }, [isLoaded, isSignedIn]);
  return <UserButton afterSignOutUrl="/sign-in" />;
}

function Sidebar({ current, base, permissions, preview, saving, reset }) {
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
      {" "}
      <div className="flex items-center gap-3 px-3">
        <span className="rounded-xl bg-indigo-500 p-2">
          <Layers size={23} />
        </span>
        <div>
          <strong className="text-xl tracking-wide">EDCI</strong>
          <p className="text-xs text-slate-300">MNNIT Allahabad</p>
        </div>
        <button
          aria-label="Close navigation"
          className="ml-auto grid size-10 place-items-center lg:hidden"
          onClick={() => close()}
        >
          <X />
        </button>
      </div>
      <nav className="mt-12 space-y-1.5" aria-label="Recruitment">
        {sections
          .filter(([path]) => permissions.sections.includes(path))
          .map(([path, label, Icon]) => (
            <Link
              key={path}
              onClick={() => close()}
              href={base + "/" + path}
              aria-current={current === path ? "page" : undefined}
              className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-slate-300 hover:bg-white/10 aria-[current=page]:bg-indigo-600 aria-[current=page]:text-white"
            >
              <Icon size={19} />
              {label}
            </Link>
          ))}
      </nav>
      {preview && (
        <div className="mt-auto border-t border-white/10 px-3 pt-5 text-xs text-slate-300">
          <p className="flex items-center gap-2 font-medium text-white">
            <FlaskConical size={16} />
            Sample data
          </p>
          <button
            disabled={saving}
            className="mt-3 underline underline-offset-4"
            onClick={() => {
              if (window.confirm("Reset all sample changes in this tab?")) {
                close();
                reset();
              }
            }}
          >
            Reset sample data
          </button>
        </div>
      )}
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
        aria-controls="staff-navigation"
        className="grid size-10 shrink-0 place-items-center lg:hidden"
        onClick={() => {
          drawer.current.showModal();
          setOpen(true);
        }}
      >
        <Menu />
      </button>
      <dialog
        id="staff-navigation"
        aria-label="Staff navigation"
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

function PreviewWorkspace({ children, account, current, pathname, role, setPreviewRole }) {
  const base = "/admin-preview";
  const permissions = permissionsFor(role);
  const allowed =
    permissions.sections.includes(current) &&
    (!pathname.endsWith("/new") || permissions.create.includes(current));
  const { data, save, saving, error, loading, message, reset, resetCount, simulate, scenario, dismiss } =
    useWorkspaceData(account.id, true, pathname);

  return (
    <AdminContext.Provider value={{ base, preview: true, data, save, saving, role, permissions }}>
      <WorkspaceShell
        base={base}
        current={current}
        pathname={pathname}
        role={role}
        account={account}
        permissions={permissions}
        preview
        setPreviewRole={setPreviewRole}
        saving={saving}
        reset={reset}
        error={error}
        message={message}
        dismiss={dismiss}
        retry={data ? undefined : () => simulate("normal")}
        simulate={simulate}
        scenario={scenario}
      >
        {loading && <LoadingRecords />}
        {data &&
          !loading &&
          (allowed ? (
            <div key={role + pathname + resetCount} className="space-y-6" aria-busy={saving}>
              {scenario === "empty" ? (
                <EmptyState
                  title={
                    current === "dashboard"
                      ? "No recruitment activity yet"
                      : "No " + current.replaceAll("-", " ") + " yet"
                  }
                  action={() => simulate("normal")}
                  actionLabel="Show sample records"
                />
              ) : (
                children
              )}
            </div>
          ) : (
            <AccessRestricted base={base} />
          ))}
      </WorkspaceShell>
    </AdminContext.Provider>
  );
}

function LiveWorkspace({ children, account, current, pathname }) {
  const base = "/admin";
  const role = account.role;
  const permissions = permissionsFor(role);
  const allowed =
    permissions.sections.includes(current) &&
    (!pathname.endsWith("/new") || permissions.create.includes(current));

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const dismiss = useCallback(() => {
    setError("");
    setMessage("");
  }, []);

  const notify = useCallback((text) => {
    setError("");
    setMessage(text);
  }, []);

  const fail = useCallback((text) => {
    setMessage("");
    setError(text);
  }, []);

  useEffect(() => {
    setError("");
  }, [pathname]);

  return (
    <AdminContext.Provider
      value={{
        base,
        preview: false,
        data: null,
        save: null,
        saving,
        setSaving,
        notify,
        fail,
        dismiss,
        role,
        permissions,
      }}
    >
      <WorkspaceShell
        base={base}
        current={current}
        pathname={pathname}
        role={role}
        account={account}
        permissions={permissions}
        preview={false}
        saving={saving}
        error={error}
        message={message}
        dismiss={dismiss}
      >
        {allowed ? (
          <div key={account.id + role + pathname} className="space-y-6" aria-busy={saving}>
            {children}
          </div>
        ) : (
          <AccessRestricted base={base} />
        )}
      </WorkspaceShell>
    </AdminContext.Provider>
  );
}

function AccessRestricted({ base }) {
  return (
    <section className="panel space-y-4 p-6" role="alert">
      <h1>Access restricted</h1>
      <p>Your current role cannot open this page.</p>
      <Link className="text-link" href={base + "/dashboard"}>
        Return to dashboard
      </Link>
    </section>
  );
}

function WorkspaceShell({
  children,
  base,
  current,
  role,
  account,
  permissions,
  preview,
  setPreviewRole,
  saving,
  reset,
  error,
  message,
  dismiss,
  retry,
  simulate,
  scenario,
}) {
  return (
    <div className="staff min-h-screen bg-[#f6f7fb] text-slate-900">
      <a
        href="#staff-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3"
      >
        Skip to content
      </a>
      <div className="lg:ml-60">
        <header className="flex min-h-[76px] flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-200 bg-white px-4 sm:px-8">
          <Sidebar
            current={current}
            base={base}
            permissions={permissions}
            preview={preview}
            saving={saving}
            reset={reset}
          />
          <div className="hidden items-center gap-2 text-sm text-slate-500 sm:flex">
            Recruitment <ChevronRight size={15} />
            <span className="text-slate-900">{sections.find(([path]) => path === current)?.[1]}</span>
          </div>
          <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
            {preview && <PreviewControls simulate={simulate} scenario={scenario} disabled={saving} />}
            {preview ? (
              <label className="grid gap-0.5 text-xs text-slate-500">
                Preview role
                <select
                  aria-label="Preview role"
                  disabled={saving}
                  value={role}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm font-semibold text-slate-800"
                  onChange={(event) => {
                    const next = event.target.value;
                    setPreviewRole(next);
                    dismiss();
                    try {
                      sessionStorage.setItem(roleKey, next);
                    } catch {
                      // The current tab can still render the selected role.
                    }
                  }}
                >
                  {STAFF_ROLES.map((value) => (
                    <option key={value} value={value}>
                      {value.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="min-w-0 flex-1 break-words text-right">
                <p className="text-sm font-semibold">{account.name}</p>
                <p className="text-xs text-slate-500">{role.replaceAll("_", " ")}</p>
              </div>
            )}
            {preview ? (
              <span className="hidden size-10 place-items-center rounded-full sm:grid bg-indigo-100 text-sm font-semibold text-indigo-800">
                YP
              </span>
            ) : (
              <Account />
            )}
          </div>
        </header>
        <main id="staff-main" tabIndex={-1} className="mx-auto max-w-[1480px] space-y-6 p-4 sm:p-8">
          {error && (
            <ErrorNotice retry={retry} dismiss={retry ? undefined : dismiss}>
              {error}
            </ErrorNotice>
          )}
          {message && (
            <Notification key={message} dismiss={dismiss}>
              {message}
            </Notification>
          )}
          {saving && (
            <p
              className="fixed bottom-4 right-4 z-20 rounded-lg bg-slate-900 px-4 py-3 text-sm text-white"
              role="status"
            >
              Saving…
            </p>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}

export default function Workspace({ children, account, preview = false }) {
  const pathname = usePathname();
  const current = pathname.split("/")[2] || "dashboard";
  const [previewRole, setPreviewRole] = useState(account.role);

  useEffect(() => {
    if (!preview) return;
    try {
      const saved = sessionStorage.getItem(roleKey);
      if (STAFF_ROLES.includes(saved)) setPreviewRole(saved);
    } catch {
      // Storage errors are surfaced by the data loader.
    }
  }, [preview]);

  if (preview) {
    return (
      <PreviewWorkspace
        account={account}
        current={current}
        pathname={pathname}
        role={previewRole}
        setPreviewRole={setPreviewRole}
      >
        {children}
      </PreviewWorkspace>
    );
  }

  return (
    <LiveWorkspace
      key={account.id + account.role}
      account={account}
      current={current}
      pathname={pathname}
    >
      {children}
    </LiveWorkspace>
  );
}
