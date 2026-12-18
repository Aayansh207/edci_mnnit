import { prisma } from "@/lib/prisma";

/**
 * Records an immutable audit trail entry for administrative or critical workflow actions.
 * Accepts an optional Prisma transaction client `tx` so audit writes participate in atomic mutations.
 *
 * @param {object} params
 * @param {string} params.actorId
 * @param {string} params.action
 * @param {string} params.entityType
 * @param {string} params.entityId
 * @param {any} [params.oldValues]
 * @param {any} [params.newValues]
 * @param {any} [params.metadata]
 * @param {any} [params.tx]
 */
export async function recordAuditLog({
  actorId,
  action,
  entityType,
  entityId,
  oldValues = undefined,
  newValues = undefined,
  metadata = undefined,
  tx = prisma,
}) {
  return tx.auditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      ...(oldValues !== undefined ? { oldValues } : {}),
      ...(newValues !== undefined ? { newValues } : {}),
      ...(metadata !== undefined ? { metadata } : {}),
    },
  });
}
