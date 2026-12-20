import { test as base, expect } from "@playwright/test";

const students = "/admin-preview/students";
const auditLog = "/admin-preview/audit-logs";
const studentName = "Aarav Mehta";
const correctionReason = "Verified the semester on the sample transcript.";
const correctionAction = "ADMIN_UPDATE_STUDENT_PROFILE";
const sampleAdminId = "00000003-1111-4111-8111-000000000001";

/** @type {import('@playwright/test').Fixtures<{ previewOnly: void }, {}, import('@playwright/test').PlaywrightTestArgs & import('@playwright/test').PlaywrightTestOptions>} */
const previewFixtures = {
  previewOnly: [
    async ({ context, baseURL }, use) => {
      const unexpectedRequests = [];
      await context.route(
        (url) => url.origin !== baseURL || url.pathname.startsWith("/api/"),
        async (route) => {
          const url = new URL(route.request().url());
          unexpectedRequests.push(url.origin + url.pathname);
          await route.abort();
        },
      );
      await use(undefined);
      expect(unexpectedRequests, "The preview should use only local sample data").toEqual([]);
    },
    { auto: true },
  ],
};
const test = base.extend(previewFixtures);

async function openStudent(page) {
  await page.goto(students);
  await expect(page.getByLabel("Preview role")).toHaveValue("ADMIN");
  await page.getByRole("link", { name: studentName, exact: true }).click();
  await expect(page.getByRole("heading", { name: studentName, exact: true })).toBeVisible();
}

function semesterValue(page) {
  return page
    .locator("dl > div")
    .filter({ has: page.getByText("Semester", { exact: true }) })
    .getByRole("definition");
}

async function openCorrection(page) {
  await page.getByRole("button", { name: "Correct profile", exact: true }).click();
  return page.locator("form").filter({
    has: page.getByRole("heading", { name: "Correct profile", exact: true }),
  });
}

test("Q05-03 · an admin correction requires a change and a reason and survives reload", async ({ page }) => {
  await openStudent(page);
  await expect(semesterValue(page)).toHaveText("5");
  const form = await openCorrection(page);
  const save = form.getByRole("button", { name: "Save correction" });
  const reason = form.getByLabel("Reason for correction");
  await reason.fill(correctionReason);
  await expect(save).toBeDisabled();

  await reason.clear();
  await form.getByLabel("Semester").fill("6");
  await expect(save).toBeDisabled();
  await reason.fill("x");
  await expect(save).toBeDisabled();
  await reason.fill(correctionReason);
  await expect(form.getByText("Before 5", { exact: true })).toBeVisible();
  await expect(form.getByText(/After 6/)).toBeVisible();

  await save.click();
  await expect(form).toHaveCount(0);
  await expect(semesterValue(page)).toHaveText("6");
  await page.reload();
  await expect(semesterValue(page)).toHaveText("6");
});

test("Q05-04 · a saved correction can be found and inspected in the audit log", async ({ page }) => {
  await openStudent(page);
  const profileId = new URL(page.url()).pathname.split("/").at(-1);
  const form = await openCorrection(page);
  await form.getByLabel("Semester").fill("6");
  await form.getByLabel("Reason for correction").fill(correctionReason);
  await form.getByRole("button", { name: "Save correction" }).click();
  await expect(semesterValue(page)).toHaveText("6");

  await page.getByRole("link", { name: "View audit log" }).click();
  await expect(page.getByLabel("Entity ID", { exact: true })).toHaveValue(profileId);
  await page.getByLabel("Actor ID", { exact: true }).fill(sampleAdminId);
  await page.getByLabel("Action", { exact: true }).fill(correctionAction.toLowerCase());
  await page.getByRole("button", { name: "Apply filters" }).click();
  const inspect = page.getByRole("button", { name: "Inspect", exact: true });
  await expect(inspect).toHaveCount(1);
  await inspect.click();

  const dialog = page.getByRole("dialog", { name: "Audit event" });
  await expect(dialog.getByText(profileId, { exact: true })).toBeVisible();
  await expect(dialog.getByText("admin@example.com", { exact: true })).toBeVisible();
  await expect(dialog.getByText(correctionAction, { exact: true })).toBeVisible();
  const change = dialog.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: "Semester", exact: true }),
  });
  await expect(change.getByRole("cell")).toHaveText(["5", "6"]);
  await expect(dialog.getByText(correctionReason)).toBeHidden();
  await dialog.getByRole("button", { name: "Show correction reason" }).click();
  await expect(dialog.getByText(correctionReason)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(inspect).toBeFocused();
  await expect(page.getByLabel("Action", { exact: true })).toHaveValue(correctionAction.toLowerCase());
});

test("Q05-01 and Q05-03 · HR can inspect a student profile with read-only access", async ({ page }) => {
  await openStudent(page);
  const form = await openCorrection(page);
  await form.getByLabel("Semester").fill("6");

  const role = page.getByLabel("Preview role");
  await role.selectOption("HR");
  await expect(page.getByRole("heading", { name: studentName, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Academic records" })).toBeVisible();
  await expect(page.getByText(/Resume\.pdf/)).toBeVisible();
  await expect(semesterValue(page)).toHaveText("5");
  await expect(form).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Correct profile", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "View audit log" })).toHaveCount(0);

  await page.goto(auditLog);
  await expect(role).toHaveValue("HR");
  await expect(page.getByRole("heading", { name: "Access restricted" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Inspect" })).toHaveCount(0);
});
