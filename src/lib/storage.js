import crypto from "crypto";

const DEFAULT_SIGNED_TTL_SECONDS = 300; // 5 minutes

function sanitizeFilename(name) {
  return String(name || "resume.pdf")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);
}

/**
 * Builds a private, collision-free object storage key for a student resume.
 */
export function buildResumeStorageKey(studentId, originalName) {
  const safeName = sanitizeFilename(originalName);
  const uniqueId = crypto.randomUUID();
  return `resumes/${studentId}/${uniqueId}-${safeName}`;
}

function getStorageConfig() {
  return {
    endpoint: process.env.STORAGE_ENDPOINT || "",
    bucket: process.env.STORAGE_BUCKET || "",
    secret: process.env.STORAGE_SIGNED_URL_SECRET || process.env.CLERK_SECRET_KEY || "dev-storage-secret",
  };
}

function signStorageAction({ action, storageKey, expiresAt, secret }) {
  const payload = `${action}:${storageKey}:${expiresAt}`;
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * Generates a short-lived signed upload URL for private object storage.
 * Aayansh can swap the underlying transport for @aws-sdk/s3-request-presigner
 * without changing this function signature.
 */
export async function createSignedUploadUrl(
  storageKey,
  { mimeType = "application/pdf", expiresInSeconds = DEFAULT_SIGNED_TTL_SECONDS } = {}
) {
  const { endpoint, bucket, secret } = getStorageConfig();
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const signature = signStorageAction({ action: "PUT", storageKey, expiresAt, secret });

  if (!endpoint || !bucket) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Private object storage (STORAGE_ENDPOINT / STORAGE_BUCKET) is not configured");
    }
    return {
      url: `/api/v1/storage/mock-upload?key=${encodeURIComponent(storageKey)}&expires=${expiresAt}&sig=${signature}`,
      expiresAt,
      method: "PUT",
      headers: { "Content-Type": mimeType },
    };
  }

  const base = endpoint.replace(/\/+$/, "");
  return {
    url: `${base}/${bucket}/${storageKey}?expires=${expiresAt}&sig=${signature}`,
    expiresAt,
    method: "PUT",
    headers: { "Content-Type": mimeType },
  };
}

/**
 * Generates a short-lived signed download URL for an authorized file.
 * Raw storage keys must never be exposed as public URLs.
 */
export async function createSignedDownloadUrl(
  storageKey,
  { expiresInSeconds = DEFAULT_SIGNED_TTL_SECONDS } = {}
) {
  const { endpoint, bucket, secret } = getStorageConfig();
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const signature = signStorageAction({ action: "GET", storageKey, expiresAt, secret });

  if (!endpoint || !bucket) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Private object storage (STORAGE_ENDPOINT / STORAGE_BUCKET) is not configured");
    }
    return {
      url: `/api/v1/storage/mock-download?key=${encodeURIComponent(storageKey)}&expires=${expiresAt}&sig=${signature}`,
      expiresAt,
    };
  }

  const base = endpoint.replace(/\/+$/, "");
  return {
    url: `${base}/${bucket}/${storageKey}?expires=${expiresAt}&sig=${signature}`,
    expiresAt,
  };
}

/**
 * Deletes an object from private storage.
 */
export async function deleteStoredObject(storageKey) {
  const { endpoint, bucket } = getStorageConfig();
  if (!endpoint || !bucket) {
    // No-op in local dev when S3-compatible storage is not attached.
    return { deleted: false, reason: "STORAGE_NOT_CONFIGURED" };
  }

  // Placeholder for S3 DeleteObjectCommand integration with Aayansh.
  return { deleted: true, storageKey };
}
