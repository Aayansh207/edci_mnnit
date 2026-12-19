// Read-only staging test. Consume a short-lived synthetic Clerk session from the environment.
import { checkPortal } from "./checks.mjs";

const { STAGING_ORIGIN, STAGING_SESSION, STAGING_ROLE } = process.env;
const paths = {
  STUDENT: "/api/v1/student/notifications",
  ADMIN: "/api/v1/admin/audit-logs",
  SUPER_ADMIN: "/api/v1/admin/audit-logs",
  HR: "/api/v1/admin/dashboard",
};
if (!STAGING_ORIGIN || !STAGING_SESSION || !Object.hasOwn(paths, STAGING_ROLE)) {
  throw Error("Set STAGING_ORIGIN, STAGING_SESSION and STAGING_ROLE");
}
const origin = new URL(STAGING_ORIGIN);
if (origin.protocol !== "https:" || origin.origin !== STAGING_ORIGIN) throw Error("Use the exact staging HTTPS origin");
async function read(path) {
  const response = await fetch(new URL(path, origin), {
    headers: { Authorization: "Bearer " + STAGING_SESSION },
    redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("Staging role check failed with HTTP " + response.status);
  const body = await response.json();
  if (!body.success) throw Error("Unexpected response");
  return body.data;
}
await checkPortal(origin);
const { user } = await read("/api/auth/me");
if (user.role !== STAGING_ROLE || user.accountStatus !== "ACTIVE") throw Error("Unexpected staging identity");
await read(paths[STAGING_ROLE]);
console.log("Staging smoke and role checks passed for", STAGING_ROLE);
