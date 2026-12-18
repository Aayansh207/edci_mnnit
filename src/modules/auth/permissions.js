import { ADMIN_ROLES, ROLES } from "@/constants/roles";

const VALID_ROLE_SET = new Set(Object.values(ROLES));

/**
 * Validates that a role string belongs to the SRS v2.0 role enum.
 */
export function normalizeRole(role) {
  if (typeof role !== "string") return null;
  const upper = role.toUpperCase();
  return VALID_ROLE_SET.has(upper) ? upper : null;
}

/**
 * Checks whether a user has one of the allowed roles.
 */
export function hasRole(user, allowedRoles) {
  if (!user || !user.role) return false;
  return allowedRoles.includes(user.role);
}

export function isStudent(user) {
  return hasRole(user, [ROLES.STUDENT]);
}

export function isAdminStaff(user) {
  return hasRole(user, ADMIN_ROLES);
}

export function isSuperAdmin(user) {
  return hasRole(user, [ROLES.SUPER_ADMIN]);
}
