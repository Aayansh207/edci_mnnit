const admin = { id: "00000003-1111-4111-8111-000000000001", email: "admin@example.com", role: "ADMIN" };
const superAdmin = {
  id: "00000003-1111-4111-8111-000000000002",
  email: "manager@example.com",
  role: "SUPER_ADMIN",
};

export function sampleAuditLogs() {
  const now = Date.now();
  return Array.from({ length: 12 }, (_, index) => {
    const actor = [admin, superAdmin, null][index % 3];
    const number = String(index + 1).padStart(12, "0");
    return {
      id: "00000004-1111-4111-8111-" + number,
      createdAt: new Date(now - (index + 1) * 3600000).toISOString(),
      actor,
      actorId: actor?.id ?? null,
      action: actor ? "APPLICATION_INTERVIEW_SCHEDULED" : "OPENING_CLOSED",
      entityType: actor ? "APPLICATION" : "OPENING",
      entityId: "00000005-1111-4111-8111-" + number,
      oldValues: { status: actor ? "SHORTLISTED" : "PUBLISHED" },
      newValues: { status: actor ? "INTERVIEW_SCHEDULED" : "CLOSED" },
    };
  });
}

export function sampleCorrectionLog(role, student, changes, reason) {
  const actor = role === "ADMIN" ? admin : superAdmin;
  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    actor,
    actorId: actor.id,
    action: "ADMIN_UPDATE_STUDENT_PROFILE",
    entityType: "STUDENT_PROFILE",
    entityId: student.id,
    oldValues: Object.fromEntries(Object.keys(changes).map((key) => [key, student[key]])),
    newValues: changes,
    metadata: { reason },
  };
}
