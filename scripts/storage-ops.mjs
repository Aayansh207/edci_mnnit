import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { Client } from "pg";
import { checkStorage, deleteStoredObject, getObject, putObject } from "../src/lib/storage.js";

async function probe() {
  await checkStorage();
  const key = "probes/" + randomUUID() + ".pdf";
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText("EDCI private storage check");
  const sample = Buffer.from(await pdf.save());
  try {
    await putObject(key, sample);
    const result = await getObject(key, "application/pdf", sample.length);
    if (!result.equals(sample)) throw Error("Object mismatch");
    try {
      await putObject(key, sample);
      throw Error("Conditional writes unsupported");
    } catch (error) {
      if (error.statusCode !== 409) throw error;
    }
  } finally {
    await deleteStoredObject(key);
  }
  try {
    await getObject(key, "application/pdf", sample.length);
    throw Error("Object still present");
  } catch (error) {
    if (error.statusCode !== 404) throw error;
  }
  console.log("Storage write, read, overwrite protection and deletion passed.");
}

async function metrics() {
  if (!process.env.DATABASE_URL) throw Error();
  const db = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  const start = Date.now();
  await db.connect();
  try {
    const { rows } = await db.query(`SELECT
      (SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()) AS connections,
      current_setting('max_connections') AS server_limit,
      (SELECT count(*) FROM storage_tasks WHERE "dueAt" < now()-interval '30 minutes') AS overdue,
      (SELECT count(*) FROM storage_tasks WHERE attempts >= 3) AS repeatedly_failed`);
    console.log(JSON.stringify({ event: "database_metrics", latencyMs: Date.now()-start, ...rows[0] }));
    if (Number(rows[0].repeatedly_failed) || Number(rows[0].overdue)) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

async function cleanup() {
  if (!process.env.DATABASE_URL) throw Error();
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  let failed = 0;
  try {
    // Claim one bounded batch. Keep expired reservations for a grace period
    // so that a final in-flight upload cannot race object removal.
    const { rows } = await db.query(`
      UPDATE storage_tasks SET "studentId"=NULL, metadata=NULL, attempts=attempts+1, "dueAt"=now()+interval '10 minutes'
      WHERE id IN (
        SELECT t.id FROM storage_tasks t
        WHERE t."dueAt" <= now() - CASE WHEN t."studentId" IS NULL THEN interval '0'
          ELSE interval '10 minutes' END
          AND NOT EXISTS (SELECT 1 FROM files f WHERE f."storageKey"=t."storageKey")
        ORDER BY t."dueAt" LIMIT 100 FOR UPDATE SKIP LOCKED
      ) RETURNING id, "storageKey"`);
    for (const row of rows) {
      try {
        await deleteStoredObject(row.storageKey);
        await db.query("DELETE FROM storage_tasks WHERE id=$1", [row.id]);
      } catch { failed++; }
    }
    console.log(JSON.stringify({ event: "storage_cleanup", attempted: rows.length, failed }));
    if (failed) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

try {
  if (process.argv[2] === "check") await probe();
  else if (process.argv[2] === "metrics") await metrics();
  else if (process.argv[2] === "cleanup") await cleanup();
  else throw Error();
} catch {
  console.error("Storage operation failed. Check storage configuration, Cloudinary permissions and connectivity.");
  process.exitCode = 1;
}
