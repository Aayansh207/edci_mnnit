import "dotenv/config";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { z } from "zod";

const input = process.argv[2];
if (!input || !process.env.DATABASE_URL) throw Error("Supply a branch JSON file and DATABASE_URL");
const branches = z.array(z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
}).strict()).min(1).parse(JSON.parse(await readFile(input, "utf8")));
if (new Set(branches.map(b => b.code)).size !== branches.length) throw Error("Duplicate branch code");
const db = new Client({ connectionString: process.env.DATABASE_URL });

async function importBranches() {
  // An existing catalogue, even one with every branch disabled, is administrator-managed.
  if (process.argv.includes("--if-empty")) {
    await db.query("LOCK TABLE branches IN SHARE ROW EXCLUSIVE MODE");
    const existing = await db.query("SELECT 1 FROM branches LIMIT 1");
    if (existing.rows.length) {
      return "Existing branch catalogue preserved.";
    }
  }
  for (const { code, name } of branches) {
    const { rows } = await db.query('SELECT name, "isActive" FROM branches WHERE code=$1', [code]);
    if (rows.length) {
      if (rows[0].name !== name || !rows[0].isActive) throw Error("Review conflicting or inactive code " + code);
      continue;
    }
    console.log("Add branch", code);
    await db.query('INSERT INTO branches (id, code, name, "isActive") VALUES ($1,$2,$3,true)', [randomUUID(), code, name]);
  }
  return process.argv.includes("--apply") ? "Branch list applied" : "Preview only. Use --apply to save.";
}

await db.connect();
try {
  await db.query("BEGIN");
  const message = await importBranches();
  const apply = process.argv.includes("--apply");
  await db.query(apply ? "COMMIT" : "ROLLBACK");
  console.log(message);
} finally {
  await db.end();
}
