import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const DEFAULT_BRANCHES = [
  { code: "CSE", name: "Computer Science and Engineering" },
  { code: "IT", name: "Information Technology" },
  { code: "ECE", name: "Electronics and Communication Engineering" },
  { code: "EE", name: "Electrical Engineering" },
  { code: "ME", name: "Mechanical Engineering" },
  { code: "CE", name: "Civil Engineering" },
  { code: "CHE", name: "Chemical Engineering" },
  { code: "BT", name: "Biotechnology" },
  { code: "PIE", name: "Production and Industrial Engineering" },
  { code: "ECM", name: "Engineering and Computational Mechanics" },
];

/**
 * Repeatable, idempotent branch import keyed by unique branch code.
 * Supports `--dry-run` to preview additions and renames without writing.
 * Preserves existing IDs and references, never deletes omitted branches, and
 * never reactivates disabled branches implicitly.
 */
async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required to run branch seed.");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    let added = 0;
    let renamed = 0;
    let unchanged = 0;
    let disabledPreserved = 0;

    for (const branch of DEFAULT_BRANCHES) {
      const existing = await prisma.branch.findUnique({
        where: { code: branch.code },
        select: { id: true, name: true, isActive: true },
      });

      if (!existing) {
        if (!dryRun) {
          await prisma.branch.create({
            data: { code: branch.code, name: branch.name, isActive: true },
          });
        }
        added += 1;
      } else {
        if (!existing.isActive) {
          disabledPreserved += 1;
        }
        if (existing.name !== branch.name) {
          if (!dryRun) {
            await prisma.branch.update({
              where: { id: existing.id },
              data: { name: branch.name },
            });
          }
          renamed += 1;
        } else {
          unchanged += 1;
        }
      }
    }

    const modeLabel = dryRun ? "[DRY RUN] " : "";
    console.log(
      `${modeLabel}Branch seed summary: ${added} added, ${renamed} renamed, ${unchanged} unchanged, ${disabledPreserved} disabled preserved (catalog size ${DEFAULT_BRANCHES.length}).`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
