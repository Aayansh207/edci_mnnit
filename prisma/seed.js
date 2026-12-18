import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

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

async function main() {
  for (const branch of DEFAULT_BRANCHES) {
    await prisma.branch.upsert({
      where: { code: branch.code },
      update: { name: branch.name, isActive: true },
      create: { code: branch.code, name: branch.name, isActive: true },
    });
  }

  console.log(`Seeded ${DEFAULT_BRANCHES.length} branches.`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
