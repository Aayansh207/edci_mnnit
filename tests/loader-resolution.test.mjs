import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

describe("Integration loader cross-platform URL resolution", () => {
  it("resolves Windows and POSIX file URLs via fileURLToPath without leading slash issues", () => {
    const posixParent = "file:///home/ci/edci_mnnit/src/lib/api-response.js";
    const posixDir = path.posix.dirname(fileURLToPath(posixParent, { windows: false }));
    assert.equal(path.posix.join(posixDir, "./errors"), "/home/ci/edci_mnnit/src/lib/errors");

    const winParent = "file:///C:/Users/Shivam%20kumar%20Sharma/edci_mnnit/src/lib/api-response.js";
    const winDir = path.win32.dirname(fileURLToPath(winParent, { windows: true }));
    assert.equal(
      path.win32.join(winDir, "./errors"),
      "C:\\Users\\Shivam kumar Sharma\\edci_mnnit\\src\\lib\\errors"
    );
  });

  it("verifies shared route-fixtures and integration scripts use fileURLToPath instead of URL.pathname", () => {
    for (const rel of [
      "scripts/route-fixtures.mjs",
      "scripts/verify-db-integration.mjs",
      "scripts/verify-sh01-regressions.mjs",
    ]) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      assert.match(content, /fileURLToPath\(context\.parentURL\)/, rel);
      assert.equal(content.includes("new URL(context.parentURL).pathname"), false, rel);
    }

    const shivamInt = fs.readFileSync(
      path.join(process.cwd(), "scripts/verify-shivam-integration.mjs"),
      "utf8"
    );
    assert.match(shivamInt, /route-fixtures\.mjs/);
    assert.equal(shivamInt.includes("new URL(context.parentURL).pathname"), false);
  });
});
