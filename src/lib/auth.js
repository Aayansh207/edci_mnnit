import { redirect } from "next/navigation";
import { ACCOUNT_STATUS } from "@/constants/roles";
import { resolveCurrentUser, normalizeRole } from "@/modules/auth";

export { normalizeRole };

/**
 * Resolves the current authenticated user for Server Components.
 * Returns null if unauthenticated.
 */
export async function getCurrentAppUser() {
  return resolveCurrentUser();
}

/**
 * Requires an authenticated, active user in Server Components.
 */
export async function requireUser() {
  const user = await getCurrentAppUser();

  if (!user) {
    redirect("/sign-in");
  }

  if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    redirect("/unauthorized");
  }

  if (!user.role) {
    redirect("/complete-signup");
  }

  return user;
}

/**
 * Requires an authenticated, active user with one of `allowedRoles` in Server Components.
 */
export async function requireRole(allowedRoles) {
  const user = await requireUser();

  if (!allowedRoles.includes(user.role)) {
    redirect("/unauthorized");
  }

  return user;
}
