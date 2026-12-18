import { prisma } from "@/lib/prisma";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/errors";
import { buildPage } from "@/lib/pagination";
import { createSignedDownloadUrl } from "@/lib/storage";
import { recordAuditLog } from "@/modules/audit";

async function resolveLogoUrl(logoFile) {
  if (!logoFile?.storageKey) return null;
  const signed = await createSignedDownloadUrl(logoFile.storageKey);
  return {
    id: logoFile.id,
    originalName: logoFile.originalName,
    mimeType: logoFile.mimeType,
    url: signed.url,
    expiresAt: signed.expiresAt,
  };
}

/**
 * Projects a company record for authorized admin/HR views.
 */
export async function toAdminCompanyDto(company) {
  const logo = await resolveLogoUrl(company.logoFile);
  return {
    id: company.id,
    name: company.name,
    description: company.description,
    website: company.website,
    industry: company.industry,
    location: company.location,
    logoFileId: company.logoFileId,
    logo,
    contactPerson: company.contactPerson,
    contactEmail: company.contactEmail,
    contactPhone: company.contactPhone,
    adminNotes: company.adminNotes,
    status: company.status,
    createdBy: company.createdBy,
    updatedBy: company.updatedBy,
    createdAt: company.createdAt,
    updatedAt: company.updatedAt,
    ...(company._count ? { openingsCount: company._count.openings ?? 0 } : {}),
    ...(Array.isArray(company.openings)
      ? {
          openings: company.openings.map((opening) => ({
            id: opening.id,
            title: opening.title,
            employmentType: opening.employmentType,
            workMode: opening.workMode,
            status: opening.status,
            deadline: opening.deadline,
            createdAt: opening.createdAt,
          })),
        }
      : {}),
  };
}

/**
 * Projects a company record for student-facing endpoints.
 * Strictly strips internal adminNotes and confidential contact fields.
 */
export async function toPublicCompanyDto(company) {
  if (!company) return null;
  const logo = await resolveLogoUrl(company.logoFile);
  return {
    id: company.id,
    name: company.name,
    description: company.description,
    website: company.website,
    industry: company.industry,
    location: company.location,
    logo,
    status: company.status,
  };
}

function buildCompanyAuditSnapshot(company) {
  return {
    name: company.name,
    description: company.description,
    website: company.website,
    industry: company.industry,
    location: company.location,
    logoFileId: company.logoFileId,
    contactPerson: company.contactPerson,
    contactEmail: company.contactEmail,
    contactPhone: company.contactPhone,
    adminNotes: company.adminNotes,
    status: company.status,
  };
}

async function assertUniqueCompanyName(name, excludeId = null) {
  const existing = await prisma.company.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError("A company with this name already exists");
  }
}

async function assertLogoFileExists(logoFileId) {
  if (!logoFileId) return;
  const file = await prisma.file.findUnique({
    where: { id: logoFileId },
    select: { id: true },
  });
  if (!file) {
    throw new BadRequestError("Referenced logo file does not exist");
  }
}

/**
 * Lists companies with server-side pagination, search, and filters.
 */
export async function listAdminCompanies(query) {
  const { page = 1, pageSize = 10, search, status, industry } = query;

  const where = {
    ...(status ? { status } : {}),
    ...(industry ? { industry: { equals: industry, mode: "insensitive" } } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { industry: { contains: search, mode: "insensitive" } },
            { location: { contains: search, mode: "insensitive" } },
            { contactPerson: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, companies] = await Promise.all([
    prisma.company.count({ where }),
    prisma.company.findMany({
      where,
      include: {
        logoFile: {
          select: { id: true, storageKey: true, originalName: true, mimeType: true },
        },
        _count: { select: { openings: true } },
      },
      orderBy: [{ createdAt: "desc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const items = await Promise.all(companies.map(toAdminCompanyDto));
  return buildPage({ items, total, page, pageSize });
}

/**
 * Fetches full admin details for a single company, including associated openings.
 */
export async function getAdminCompanyById(companyId) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    include: {
      logoFile: {
        select: { id: true, storageKey: true, originalName: true, mimeType: true },
      },
      _count: { select: { openings: true } },
      openings: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          employmentType: true,
          workMode: true,
          status: true,
          deadline: true,
          createdAt: true,
        },
      },
    },
  });

  if (!company) {
    throw new NotFoundError("Company not found");
  }

  return toAdminCompanyDto(company);
}

/**
 * Creates a new company and records an audit entry.
 */
export async function createCompany({ userId, payload }) {
  await assertUniqueCompanyName(payload.name);
  await assertLogoFileExists(payload.logoFileId);

  const createdCompany = await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: payload.name,
        description: payload.description ?? null,
        website: payload.website ?? null,
        industry: payload.industry ?? null,
        location: payload.location ?? null,
        logoFileId: payload.logoFileId ?? null,
        contactPerson: payload.contactPerson ?? null,
        contactEmail: payload.contactEmail ?? null,
        contactPhone: payload.contactPhone ?? null,
        adminNotes: payload.adminNotes ?? null,
        status: payload.status ?? "ACTIVE",
        createdBy: userId,
        updatedBy: userId,
      },
      include: {
        logoFile: {
          select: { id: true, storageKey: true, originalName: true, mimeType: true },
        },
        _count: { select: { openings: true } },
      },
    });

    await recordAuditLog({
      tx,
      actorId: userId,
      action: "COMPANY_CREATED",
      entityType: "Company",
      entityId: company.id,
      newValues: buildCompanyAuditSnapshot(company),
    });

    return company;
  });

  return toAdminCompanyDto(createdCompany);
}

/**
 * Updates mutable company metadata and records before/after values in the audit log.
 */
export async function updateCompany({ companyId, userId, payload }) {
  const existing = await prisma.company.findUnique({
    where: { id: companyId },
  });

  if (!existing) {
    throw new NotFoundError("Company not found");
  }

  if (payload.name && payload.name.toLowerCase() !== existing.name.toLowerCase()) {
    await assertUniqueCompanyName(payload.name, companyId);
  }

  if (payload.logoFileId !== undefined) {
    await assertLogoFileExists(payload.logoFileId);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const company = await tx.company.update({
      where: { id: companyId },
      data: {
        ...(payload.name !== undefined ? { name: payload.name } : {}),
        ...(payload.description !== undefined ? { description: payload.description } : {}),
        ...(payload.website !== undefined ? { website: payload.website } : {}),
        ...(payload.industry !== undefined ? { industry: payload.industry } : {}),
        ...(payload.location !== undefined ? { location: payload.location } : {}),
        ...(payload.logoFileId !== undefined ? { logoFileId: payload.logoFileId } : {}),
        ...(payload.contactPerson !== undefined ? { contactPerson: payload.contactPerson } : {}),
        ...(payload.contactEmail !== undefined ? { contactEmail: payload.contactEmail } : {}),
        ...(payload.contactPhone !== undefined ? { contactPhone: payload.contactPhone } : {}),
        ...(payload.adminNotes !== undefined ? { adminNotes: payload.adminNotes } : {}),
        ...(payload.status !== undefined ? { status: payload.status } : {}),
        updatedBy: userId,
      },
      include: {
        logoFile: {
          select: { id: true, storageKey: true, originalName: true, mimeType: true },
        },
        _count: { select: { openings: true } },
        openings: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            employmentType: true,
            workMode: true,
            status: true,
            deadline: true,
            createdAt: true,
          },
        },
      },
    });

    await recordAuditLog({
      tx,
      actorId: userId,
      action: "COMPANY_UPDATED",
      entityType: "Company",
      entityId: company.id,
      oldValues: buildCompanyAuditSnapshot(existing),
      newValues: buildCompanyAuditSnapshot(company),
    });

    return company;
  });

  return toAdminCompanyDto(updated);
}

/**
 * Activates or deactivates a company without deleting historical openings or applications.
 */
export async function updateCompanyStatus({ companyId, userId, status }) {
  const existing = await prisma.company.findUnique({
    where: { id: companyId },
  });

  if (!existing) {
    throw new NotFoundError("Company not found");
  }

  if (existing.status === status) {
    return getAdminCompanyById(companyId);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const company = await tx.company.update({
      where: { id: companyId },
      data: {
        status,
        updatedBy: userId,
      },
      include: {
        logoFile: {
          select: { id: true, storageKey: true, originalName: true, mimeType: true },
        },
        _count: { select: { openings: true } },
        openings: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            employmentType: true,
            workMode: true,
            status: true,
            deadline: true,
            createdAt: true,
          },
        },
      },
    });

    await recordAuditLog({
      tx,
      actorId: userId,
      action: status === "INACTIVE" ? "COMPANY_DEACTIVATED" : "COMPANY_ACTIVATED",
      entityType: "Company",
      entityId: company.id,
      oldValues: { status: existing.status },
      newValues: { status: company.status },
    });

    return company;
  });

  return toAdminCompanyDto(updated);
}
