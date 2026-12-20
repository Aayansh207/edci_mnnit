import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = process.cwd();

function resolveWorkspaceTarget(specifier) {
  if (!specifier.startsWith("@/")) return null;
  const base = path.join(rootDir, "src", specifier.slice(2));
  for (const candidate of [
    base,
    `${base}.js`,
    `${base}.ts`,
    path.join(base, "index.js"),
    path.join(base, "index.ts"),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return { shortCircuit: true, url: "test://server-only" };
    }
    if (specifier === "@clerk/nextjs/server") {
      return { shortCircuit: true, url: "test://clerk-server" };
    }
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    if (specifier.startsWith("@/")) {
      const target = resolveWorkspaceTarget(specifier);
      if (target) return { shortCircuit: true, url: target };
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith(pathToFileURL(path.join(rootDir, "src")).href)
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const raw = path.join(parentDir, specifier);
      if (!fs.existsSync(raw) || fs.statSync(raw).isDirectory()) {
        for (const candidate of [
          `${raw}.js`,
          `${raw}.ts`,
          path.join(raw, "index.js"),
          path.join(raw, "index.ts"),
        ]) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return { shortCircuit: true, url: pathToFileURL(candidate).href };
          }
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === "test://server-only") {
      return { shortCircuit: true, format: "module", source: "export default {};" };
    }
    if (url === "test://clerk-server") {
      return {
        shortCircuit: true,
        format: "module",
        source: `export async function currentUser() { return globalThis.__SHIVAM_INT_CLERK__ ?? null; }`,
      };
    }
    return nextLoad(url, context);
  },
});

export function setClerkUser(user) {
  globalThis.__SHIVAM_INT_CLERK__ = user;
}

export function makeRequest(urlPath, method = "GET", body = undefined) {
  const url = new URL(`http://127.0.0.1:3000${urlPath}`);
  const req = new Request(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  Object.defineProperty(req, "nextUrl", { value: url });
  return req;
}

export async function readResponse(response) {
  return { status: response.status, json: await response.json() };
}
