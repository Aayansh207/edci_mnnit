import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, unlink, link, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { SignJWT, jwtVerify } from "jose";
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from "./errors.js";
import { MAX_RESUME_SIZE_BYTES } from "../modules/resumes/resumes.validation.js";

const unavailable = () => new AppError("Private file storage is unavailable", 503, "STORAGE_UNAVAILABLE");

export function storageConfig() {
  const env = process.env;
  const driver = env.STORAGE_DRIVER || "cloudinary";
  if (driver === "filesystem") {
    const root = env.STORAGE_DIRECTORY || path.join(homedir(), ".local", "share", "edci", "files");
    const relative = path.relative(process.cwd(), root);
    if (!path.isAbsolute(root) || !relative.startsWith(".." + path.sep) || path.resolve(root) === "/") throw unavailable();
    return { root };
  }
  const { CLOUDINARY_CLOUD_NAME: cloud_name, CLOUDINARY_API_KEY: api_key,
    CLOUDINARY_API_SECRET: api_secret } = env;
  if (driver !== "cloudinary" || !cloud_name || !api_key || !api_secret ||
      !/^[a-zA-Z0-9_-]+$/.test(cloud_name)) throw unavailable();
  return {
    cloud: { cloud_name, api_key, api_secret, secure: true, timeout: 20000,
      resource_type: /** @type {const} */ ("raw"), type: /** @type {const} */ ("authenticated") },
  };
}

async function storageCall(action) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === "ENOENT") throw new NotFoundError("File not found");
    if (error.code === "EEXIST") throw new ConflictError("Upload already received");
    throw unavailable();
  }
}

async function signingKey() {
  const { root } = storageConfig();
  const configured = process.env.STORAGE_SIGNED_URL_SECRET;
  if (configured && Buffer.byteLength(configured) >= 32) return Buffer.from(configured);
  if (!root || configured) throw unavailable();
  // Local installations share a randomly generated key across restarts and workers.
  return storageCall(async () => {
    await mkdir(root, { recursive: true, mode: 0o700 });
    const file = path.join(root, ".link-key");
    let key;
    try {
      key = await readFile(file);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await writeOnce(file, randomBytes(32)).catch(conflict => {
        if (conflict.code !== "EEXIST") throw conflict;
      });
      key = await readFile(file);
    }
    if (key.length !== 32) throw unavailable();
    return key;
  });
}

export async function checkStorage() {
  await signingKey();
}

async function issueLink(id, method, ttl) {
  const expiresAt = Math.floor(Date.now() / 1000) + ttl;
  const token = await new SignJWT({}).setProtectedHeader({ alg: "HS256" })
    .setAudience("edci-files-" + method).setSubject(id).setExpirationTime(expiresAt).sign(await signingKey());
  return { url: "/api/v1/storage/file?token=" + token, expiresAt };
}

export async function verifyFileLink(token, method) {
  const key = await signingKey();
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"], audience: "edci-files-" + method, requiredClaims: ["sub", "exp"],
    });
    return payload.sub;
  } catch {
    throw new ForbiddenError("Invalid or expired file link");
  }
}

export async function createSignedUploadUrl(id) {
  await checkStorage();
  return { ...await issueLink(id, "PUT", 300), method: "PUT", headers: { "Content-Type": "application/pdf" } };
}

export function createSignedDownloadUrl(fileId, { expiresInSeconds = 300 } = {}) {
  return issueLink(fileId, "GET", expiresInSeconds);
}

function localFile(root, key) {
  if (!/^[\w-]+(\/[\w.-]+)+$/.test(key) || key.split("/").some(part => part.startsWith("."))) throw unavailable();
  return path.join(root, key);
}

// Link a fully written private inode without replacing an existing version.
async function writeOnce(file, bytes) {
  const temp = file + "." + randomUUID();
  try {
    await writeFile(temp, bytes, { flag: "wx", mode: 0o600 });
    await link(temp, file);
  } finally {
    await unlink(temp).catch(() => {});
  }
}

export async function putObject(key, bytes) {
  const { root, cloud } = storageConfig();
  await storageCall(async () => {
    if (root) {
      const file = localFile(root, key);
      await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
      await writeOnce(file, bytes);
    } else {
      // Raw asset IDs include the extension. Do not expose the provider URL.
      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({
          ...cloud, public_id: key, overwrite: false, unique_filename: false,
          disable_promises: true,
        }, (error, asset) => error ? reject(error) : resolve(asset));
        stream.once("error", reject);
        stream.end(bytes);
      });
      if (result?.existing) throw new ConflictError("Upload already received");
      if (result?.public_id !== key || result.type !== "authenticated" ||
          result.resource_type !== "raw" || result.bytes !== bytes.length) throw unavailable();
    }
  });
}

export async function getObject(key, mimeType, size) {
  if (size < 1 || size > MAX_RESUME_SIZE_BYTES) throw new ValidationError("Invalid file size");
  const { root, cloud } = storageConfig();
  return storageCall(async () => {
    let bytes;
    if (root) {
      const file = localFile(root, key);
      if ((await stat(file)).size !== size) throw unavailable();
      bytes = await readFile(file);
    } else {
      // Cloudinary signs the exact raw public ID. The server redeems the
      // short-lived URL only after the gateway has checked application access.
      const url = cloudinary.utils.private_download_url(key, "", {
        ...cloud, expires_at: Math.floor(Date.now() / 1000) + 60,
      });
      const response = await fetch(url, {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20000),
      });
      if (response.status === 404) throw new NotFoundError("File not found");
      const type = response.headers.get("content-type")?.split(";")[0];
      if (!response.ok || !response.body || (type !== mimeType && type !== "application/octet-stream")) {
        await response.body?.cancel();
        throw unavailable();
      }
      const reader = response.body.getReader();
      const chunks = [];
      let length = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > size) {
          await reader.cancel();
          throw unavailable();
        }
        chunks.push(value);
      }
      bytes = Buffer.concat(chunks);
    }
    if (bytes.length !== size) throw unavailable();
    return bytes;
  });
}

export async function deleteStoredObject(key) {
  const { root, cloud } = storageConfig();
  await storageCall(async () => {
    if (root) {
      try { await unlink(localFile(root, key)); }
      catch (error) { if (error.code !== "ENOENT") throw error; }
    } else {
      const result = await cloudinary.uploader.destroy(key, { ...cloud, invalidate: true });
      if (!["ok", "not found"].includes(result?.result)) throw unavailable();
    }
  });
}
