import assert from "node:assert/strict";
import test from "node:test";
import { dashboardSetup } from "../src/features/student/dashboard-utils.js";
import { studentSection } from "../src/features/student/navigation.js";

const complete = { completed: true, percentage: 100, missingFields: [] };

test("the dashboard and nested records highlight their student section", () => {
  assert.equal(studentSection("/student"), "/student/dashboard");
  assert.equal(studentSection("/student/applications/123"), "/student/applications");
  assert.equal(studentSection("/student/openings/456"), "/student/openings");
  assert.equal(studentSection("/student/notifications"), "/student/notifications");
});

test("both legacy URLs and the academic completion action lead to the combined section", () => {
  const combined = "/student/academics-resume";
  for (const section of ["academics", "resumes", "academics-resume"]) {
    assert.equal(studentSection(`/student/${section}`), combined);
  }
  const { steps } = dashboardSetup(complete);
  assert.deepEqual(steps.map((step) => step.href), ["/student/profile", combined]);
});

test("a completed profile does not require a stored résumé", () => {
  const setup = dashboardSetup(complete);
  assert.equal(setup.percentage, 100);
  assert.equal(setup.ready, true);
  assert.deepEqual(setup.steps.map((step) => step.done), [true, true]);
});

test("the dashboard distinguishes missing academics from missing personal details", () => {
  const academic = dashboardSetup({ completed: false, percentage: 86, missingFields: ["academics"] });
  assert.deepEqual(academic.steps.map((step) => step.done), [true, false]);
  assert.match(academic.message, /academic record/);
  const personal = dashboardSetup({ completed: false, percentage: 71, missingFields: ["phone", "academics"] });
  assert.equal(personal.ready, false);
  assert.match(personal.message, /Phone number/);
  assert.deepEqual(personal.steps.map((step) => step.done), [false, false]);
});

test("no profile directs a new student to create one", () => {
  const setup = dashboardSetup({ completed: false, percentage: 0, missingFields: ["fullName", "academics"] });
  assert.equal(setup.ready, false);
  assert.match(setup.message, /Create your profile/);
  assert.ok(setup.steps.every((step) => !step.done));
});
