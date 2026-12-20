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

function toAuditLogDto(entry) {
  return {
    id: entry.id,
    actorId: entry.actorId,
    actor: entry.actor
      ? {
          id: entry.actor.id,
          email: entry.actor.email,
          role: entry.actor.role,
        }
      : null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    oldValues: entry.oldValues ?? null,
    newValues: entry.newValues ?? null,
    metadata: entry.metadata ?? null,
    createdAt: entry.createdAt,
  };
}

/**
 * Lists immutable audit log entries with pagination and filtering for ADMIN/SUPER_ADMIN review.
 *
 * @param {object} query
 * @param {number} [query.page]
 * @param {number} [query.pageSize]
 * @param {string} [query.actorId]
 * @param {string} [query.action]
 * @param {string} [query.entityType]
 * @param {string} [query.entityId]
 * @param {Date} [query.from]
 * @param {Date} [query.to]
 */
export async function listAuditLogs(query = {}) {
  const { page = 1, pageSize = 20, actorId, action, entityType, entityId, from, to } = query;

  const where = {
    ...(actorId ? { actorId } : {}),
    ...(action ? { action: { equals: action, mode: "insensitive" } } : {}),
    ...(entityType ? { entityType: { equals: entityType, mode: "insensitive" } } : {}),
    ...(entityId ? { entityId } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        actor: {
          select: { id: true, email: true, role: true },
        },
      },
    }),
  ]);

  return {
    items: rows.map(toAuditLogDto),
    total,
    page,
    pageSize,
  };
}
