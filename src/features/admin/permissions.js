import { ROLES } from "../../constants/roles.js";

// Provisional interface rules. The API will supply record-specific permissions.
export function permissionsFor(role) {
  const manager = role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN;
  const staff = manager || role === ROLES.HR;
  const sections = staff ? ["dashboard", "students", "openings", "applications", "interviews"] : [];
  if (manager) sections.push("companies", "audit-logs");
  return {
    sections,
    correctStudents: manager,
    create: manager ? ["companies", "openings", "interviews"] : staff ? ["interviews"] : [],
    manageOpenings: manager,
    archive: role === ROLES.SUPER_ADMIN,
    finalSelection: manager,
    feedback: manager,
  };
}
