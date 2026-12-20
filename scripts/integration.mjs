import "dotenv/config";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Only connect to a local maintenance database. Never migrate DATABASE_URL.
const { POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_PORT = "5432" } = process.env;
if (!POSTGRES_USER || !POSTGRES_PASSWORD || !/^\d+$/.test(POSTGRES_PORT)) throw Error("Local PostgreSQL settings required");
const url = new URL("postgresql://127.0.0.1:" + POSTGRES_PORT + "/postgres");
url.username = POSTGRES_USER;
url.password = POSTGRES_PASSWORD;
const db = new Client({ connectionString: url.href });
await db.connect();
try {
  for (const suite of ["verify-db-integration", "verify-shivam-integration", "verify-storage"]) {
    const id = "edci_test_" + randomUUID().replaceAll("-", "");
    const directory = await mkdtemp(join(tmpdir(), "edci-test-"));
    url.pathname = "/" + id;
    /** @type {NodeJS.ProcessEnv} */
    const env = { ...process.env, DATABASE_URL: url.href, STORAGE_DRIVER: "filesystem",
      STORAGE_DIRECTORY: directory, STORAGE_SIGNED_URL_SECRET: "", NODE_ENV: "test" };
    const run = (file, ...args) => execFileSync(process.execPath, ["scripts/" + file + ".mjs", ...args], { env, stdio: "inherit" });
    try {
      await db.query("CREATE DATABASE " + id);
      try {
        execFileSync("npm", ["run", "migrate"], { env, stdio: "inherit" });
        if (suite === "verify-storage") {
          const list = join(directory, "branches.json");
          await writeFile(list, JSON.stringify([{ code: "TEST", name: "Test Branch" }]));
          run("branches", list, "--apply");
          run("branches", list, "--apply");
          run("storage-ops", "check");
        }
        run(suite);
      } finally {
        await db.query("DROP DATABASE " + id + " WITH (FORCE)");
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
} finally {
  await db.end();
}
