import { expect, test } from "@playwright/test";

const list = "/student/openings";
const detail = list + "/role-1";
const application = { id: "application-1", status: "SUBMITTED" };

async function mockStudent(page, outcome = "success") {
  const opening = {
    id: "role-1", title: "Design intern", company: { name: "Example Labs" },
    status: "PUBLISHED", workMode: "REMOTE", employmentType: "INTERN",
    deadline: new Date(Date.now() + 3_600_000).toISOString(),
    eligibility: { status: "ELIGIBLE", reasons: [] },
    application: null,
  };
  const submissions = [];
  let failRefresh = false;

  await page.route("**/api/v1/student/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice("/api/v1/student/".length);
    const ok = (data, status = 200) => route.fulfill({ status, json: { success: true, data } });
    const reject = (status, error) => route.fulfill({ status, json: { success: false, error } });

    if (path === "resumes") return ok({ resumes: [
      { id: "pending", status: "PENDING", title: "Incomplete" },
      { id: "ready", status: "READY", title: "Design CV" },
    ] });
    if (path === "openings/role-1/apply" && request.method() === "POST") {
      submissions.push(request.postDataJSON());
      if (outcome === "ineligible") {
        opening.eligibility = { status: "INELIGIBLE", reasons: ["Branch requirement not satisfied"] };
        return reject(403, {
          code: "ELIGIBILITY_NOT_MET", message: "Not eligible", details: opening.eligibility.reasons,
        });
      }
      opening.application = application;
      if (outcome === "duplicate") {
        return reject(409, { code: "CONFLICT", message: "You have already applied to this opening" });
      }
      if (outcome === "lost") {
        failRefresh = true;
        return route.abort();
      }
      return ok({ application }, 201);
    }
    if (path === "openings") {
      if (failRefresh) {
        failRefresh = false;
        return reject(503, { message: "Openings temporarily unavailable" });
      }
      return ok({ items: [opening], total: 1, page: 1, pageSize: 8 });
    }
    if (path === "openings/role-1") return ok({ opening });
    if (path === "openings/role-1/eligibility") {
      if (outcome === "unknown") return reject(503, { message: "Check unavailable" });
      return ok({ ...opening.eligibility, deadline: opening.deadline, isAcceptingApplications: true });
    }
    return route.abort();
  });
  return submissions;
}

async function begin(page, path) {
  await page.goto(path);
  await expect(page.getByText("Open", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Apply( now)?$/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("combobox")).toHaveValue("ready");
  await expect(dialog.getByRole("option")).toHaveCount(1);
  return dialog.getByRole("button", { name: "Confirm & apply" });
}

async function expectApplied(page) {
  await expect(page.getByText("Applied", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Apply( now)?$/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^(View application|Application)$/ }).first())
    .toHaveAttribute("href", "/student/applications/application-1");
}

for (const path of [list, detail]) {
  test(`apply on ${path} and retain the status across reload and navigation`, async ({ page }) => {
    if (path === detail) await page.setViewportSize({ width: 390, height: 844 });
    const submissions = await mockStudent(page);
    const confirm = await begin(page, path);
    await confirm.click();
    await expectApplied(page);
    await page.reload();
    await expectApplied(page);
    await page.goto(path === list ? detail : list);
    await expectApplied(page);
    expect(submissions).toEqual([{ resumeId: "ready" }]);
  });
}

test("an open dialog stops accepting submissions at the deadline", async ({ page }) => {
  await page.clock.install();
  const submissions = await mockStudent(page);
  const confirm = await begin(page, list);
  await expect(confirm).toBeEnabled();
  await page.clock.fastForward(3_601_000);
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Applications have closed");
  await expect(confirm).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Closed", { exact: true })).toBeVisible();
  expect(submissions).toHaveLength(0);
});

test("a duplicate response reconciles with the existing application", async ({ page }) => {
  const submissions = await mockStudent(page, "duplicate");
  await (await begin(page, detail)).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("already applied");
  await page.getByRole("button", { name: "Refresh opening" }).click();
  await expectApplied(page);
  expect(submissions).toHaveLength(1);
});

test("a rejected application shows the server reason and refreshes availability", async ({ page }) => {
  await mockStudent(page, "ineligible");
  const confirm = await begin(page, list);
  await confirm.click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Branch requirement not satisfied");
  await expect(confirm).toHaveCount(0);
  await page.getByRole("button", { name: "Refresh opening" }).click();
  await expect(page.getByText("Unavailable", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);
});

test("a lost confirmation and failed refresh never offer a stale Apply button", async ({ page }) => {
  const submissions = await mockStudent(page, "lost");
  await (await begin(page, list)).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("couldn't confirm");
  await page.getByRole("button", { name: "Refresh opening" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "temporarily unavailable" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);
  await page.getByRole("button", { name: "Retry" }).click();
  await expectApplied(page);
  expect(submissions).toHaveLength(1);
});

test("an unavailable eligibility check keeps Apply off the detail page", async ({ page }) => {
  await mockStudent(page, "unknown");
  await page.goto(detail);
  await expect(page.getByText("Check details", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply now" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
});

test("choosing a new upload prevents submitting the previous résumé", async ({ page }) => {
  const submissions = await mockStudent(page);
  const confirm = await begin(page, list);
  await page.getByRole("button", { name: "Upload an application PDF" }).click();
  await expect(confirm).toBeDisabled();
  await page.getByRole("button", { name: "Use a saved résumé" }).click();
  await expect(confirm).toBeEnabled();
  expect(submissions).toHaveLength(0);
});
