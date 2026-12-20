import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { retrySeconds } from "../src/lib/request-limits.js";
import { updateAcademicSchema } from "../src/modules/students/students.validation.js";
import { updateOpeningSchema } from "../src/modules/openings/openings.validation.js";
import { updateCompanySchema } from "../src/modules/companies/companies.validation.js";

test("partial updates preserve omitted values and accept explicit resets", () => {
  assert.deepEqual(updateAcademicSchema.parse({ institution: "Example" }), { institution: "Example" });
  assert.deepEqual(updateAcademicSchema.parse({ backlogs: 0 }), { backlogs: 0 });
  assert.deepEqual(updateCompanySchema.parse({ description: "Updated" }), { description: "Updated" });
  assert.deepEqual(updateOpeningSchema.parse({ title: "New role" }), { title: "New role" });
  assert.deepEqual(updateOpeningSchema.parse({ eligibleBranchIds: [] }), { eligibleBranchIds: [] });
});

test("write windows are independent per identity and operation and reset on time", () => {
  for (const [path, method, limit] of /** @type {const} */ ([
    ["/api/v1/admin/applications/bulk-action", "POST", 10],
    ["/api/v1/storage/file", "GET", 30],
    ["/api/v1/student/profile", "PATCH", 60],
  ])) {
    for (let i = 0; i < limit; i++) assert.equal(retrySeconds("a", path, method, 0), 0);
    assert.equal(retrySeconds("a", path, method, 1500), 59);
    assert.equal(retrySeconds("b", path, method, 1500), 0);
    assert.equal(retrySeconds("a", path, method, 60000), 0);
  }
});

for (const scenario of ["first", "upgrade", "repeat", "storage-failed", "migration-failed", "unhealthy", "start-failed"]) {
  test("release rehearsal with Docker stub — " + scenario, () => {
    const dir = mkdtempSync(join(tmpdir(), "edci-activation-"));
    try {
      const sha = "a".repeat(40);
      const keys = ["DATABASE_URL", "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY",
        "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "STORAGE_SIGNED_URL_SECRET"];
      writeFileSync(join(dir, "runtime.env"), "STORAGE_DRIVER=cloudinary\n" + keys.map(k => k + "=fixture").join("\n"));
      writeFileSync(join(dir, "migrate.env"), "DATABASE_URL=fixture");
      const script = readFileSync("ops/activate.sh", "utf8").replaceAll("/etc/edci", dir);
      const stub = `
        sleep() { :; }
        docker() {
          echo "$*" >> "$LOG"
          case "$*" in
            'container inspect edci-web') [[ $SCENARIO != first ]] ;;
            'container inspect edci-previous') [[ $SCENARIO == repeat || -f "$LOG.previous" ]] ;;
            'rename edci-web edci-previous') touch "$LOG.previous" ;;
            run*edci-ops*) [[ $SCENARIO != storage-failed ]] ;;
            run*edci-migrate*) [[ $SCENARIO != migration-failed ]] ;;
            'run -d'*) [[ $SCENARIO != start-failed ]] ;;
            'inspect -f'*) if [[ $SCENARIO == unhealthy ]]; then echo unhealthy; else echo healthy; fi ;;
            *) return 0 ;;
          esac
        }
      `;
      const log = join(dir, "calls");
      const result = spawnSync("bash", ["-s", "--", sha], {
        input: stub + script, env: { ...process.env, LOG: log, SCENARIO: scenario },
      });
      const calls = readFileSync(log, "utf8");
      if (["first", "upgrade", "repeat"].includes(scenario)) {
        assert.equal(result.status, 0);
        assert.equal(calls.includes("rm -f edci-previous"), scenario === "repeat");
        assert.equal(calls.includes("stop edci-web"), scenario !== "first");
      } else {
        assert.equal(result.status, 1);
        if (scenario.endsWith("failed") && scenario !== "start-failed") assert.doesNotMatch(calls, /stop edci-web/);
        else assert.match(calls, /rename edci-previous edci-web[\s\S]+start edci-web/);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
