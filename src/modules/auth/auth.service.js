import { currentUser } from "@clerk/nextjs/server";
import { ACCOUNT_STATUS, ROLES, STARTUP_ROLE } from "@/constants/roles";
import { prisma } from "@/lib/prisma";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/lib/errors";
import { normalizeRole } from "./permissions";

function extractPrimaryEmail(clerkUser) {
  const primary = clerkUser.emailAddresses?.find(
    (item) => item.id === clerkUser.primaryEmailAddressId
  );
  return primary?.emailAddress ?? clerkUser.emailAddresses?.[0]?.emailAddress ?? null;
}

/**
 * Resolves the authenticated Clerk identity to a local `users` record.
 * Creates the local `users` row on first sign-in if not yet synced by webhook.
 * Returns `null` when unauthenticated.
 */
export async function resolveCurrentUser() {
  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const email = extractPrimaryEmail(clerkUser);
  if (!email) {
    throw new UnauthorizedError("Authenticated account is missing a primary email");
  }

  let dbUser = await prisma.user.findUnique({
    where: { clerkUserId: clerkUser.id },
  });

  // Keep legacy startup accounts outside the recruitment database.
  if (clerkUser.publicMetadata?.role === STARTUP_ROLE) {
    return {
      role: STARTUP_ROLE,
      firstName: clerkUser.firstName ?? "",
      accountStatus: dbUser?.accountStatus ?? ACCOUNT_STATUS.ACTIVE,
    };
  }

  if (!dbUser) {
    const metadataRole = normalizeRole(clerkUser.publicMetadata?.role);
    dbUser = await prisma.user.upsert({
      where: { clerkUserId: clerkUser.id },
      update: { email },
      create: {
        clerkUserId: clerkUser.id,
        email,
        role: metadataRole ?? ROLES.STUDENT,
        accountStatus: ACCOUNT_STATUS.ACTIVE,
      },
    });
  } else if (dbUser.email !== email) {
    const emailOwner = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (emailOwner && emailOwner.id !== dbUser.id) {
      throw new ConflictError("Primary email is already associated with another account");
    }
    dbUser = await prisma.user.update({
      where: { id: dbUser.id },
      data: { email },
    });
  }

  return {
    id: dbUser.id,
    clerkUserId: dbUser.clerkUserId,
    email: dbUser.email,
    role: dbUser.role,
    accountStatus: dbUser.accountStatus,
    firstName: clerkUser.firstName ?? "",
    lastName: clerkUser.lastName ?? "",
    fullName: [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" "),
    imageUrl: clerkUser.imageUrl ?? null,
  };
}

/**
 * Ensures the request is authenticated and the local account is ACTIVE.
 * Throws 401 if unauthenticated or 403 if DISABLED.
 */
export async function requireApiUser() {
  const user = await resolveCurrentUser();

  if (!user) {
    throw new UnauthorizedError("Authentication required");
  }

  if (user.role === STARTUP_ROLE) {
    throw new ForbiddenError("Startup accounts cannot access recruitment APIs");
  }

  if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new ForbiddenError("Your account has been disabled. Contact EDC administration.");
  }

  return user;
}

/**
 * Ensures the authenticated, active user holds one of `allowedRoles`.
 */
export async function requireApiRole(allowedRoles) {
  const user = await requireApiUser();

  if (!allowedRoles.includes(user.role)) {
    throw new ForbiddenError("You do not have permission to access this resource");
  }

  return user;
}

/**
 * Resolves the authenticated STUDENT user along with their `student_profiles` row.
 * Set `requireProfile = false` when creating/initializing the profile for the first time.
 */
export async function requireStudentContext({ requireProfile = true } = {}) {
  const user = await requireApiRole([ROLES.STUDENT]);

  const studentProfile = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    include: { branch: true },
  });

  if (requireProfile && !studentProfile) {
    throw new NotFoundError("Student profile not found. Please complete your profile first.", {
      profileRequired: true,
    });
  }

  return { user, studentProfile };
}
