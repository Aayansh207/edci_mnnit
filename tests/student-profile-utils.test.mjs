import test from "node:test";
import assert from "node:assert/strict";
import {
  buildProfilePayload,
  computeLiveCompletion,
  EMPTY_PROFILE_FORM,
  extractLocalExtras,
  orderProfileBranches,
  OTHER_BRANCH_VALUE,
  profileToForm,
  validateProfileForm,
} from "../src/features/student/profile-utils.js";

const SAMPLE_BRANCH_ID = "11111111-1111-4111-8111-111111111111";

test("profileToForm maps backend profile and local preview extras", () => {
  const form = profileToForm(
    {
      enrollmentNumber: "20234001",
      fullName: "Aarav Sharma",
      phone: "+91 9876543210",
      branchId: SAMPLE_BRANCH_ID,
      batchYear: 2027,
      currentSemester: 5,
    },
    {
      secondaryEmail: "aarav.alt@example.com",
      course: "B.Tech",
      customBranch: "",
    }
  );

  assert.equal(form.secondaryEmail, "aarav.alt@example.com");
  assert.equal(form.course, "B.Tech");
  assert.equal(form.branchId, SAMPLE_BRANCH_ID);
  assert.equal(form.customBranch, "");
});

test("profileToForm switches branchId to OTHER_BRANCH_VALUE when customBranch is set", () => {
  const form = profileToForm(
    {
      enrollmentNumber: "20234002",
      fullName: "Diya Verma",
      phone: "+91 9123456789",
      branchId: SAMPLE_BRANCH_ID,
      batchYear: 2027,
      currentSemester: 5,
    },
    {
      secondaryEmail: "",
      course: "M.Tech",
      customBranch: "Data Science & AI",
    }
  );

  assert.equal(form.branchId, OTHER_BRANCH_VALUE);
  assert.equal(form.customBranch, "Data Science & AI");
  assert.deepEqual(extractLocalExtras(form), {
    secondaryEmail: "",
    course: "M.Tech",
    customBranch: "Data Science & AI",
  });
});

test("validateProfileForm validates secondaryEmail and customBranch", () => {
  const baseline = {
    ...EMPTY_PROFILE_FORM,
    enrollmentNumber: "20234001",
    fullName: "Aarav Sharma",
    phone: "9876543210",
    branchId: SAMPLE_BRANCH_ID,
    batchYear: "2027",
    currentSemester: "5",
  };

  const invalidEmailErrors = validateProfileForm(
    { ...baseline, secondaryEmail: "not-an-email" },
    false,
    baseline
  );
  assert.ok(invalidEmailErrors.secondaryEmail);

  const validEmailErrors = validateProfileForm(
    { ...baseline, secondaryEmail: "alt@example.com", course: "B.Tech" },
    false,
    baseline
  );
  assert.deepEqual(validEmailErrors, {});

  const missingCustomErrors = validateProfileForm(
    { ...baseline, branchId: OTHER_BRANCH_VALUE, customBranch: "" },
    false,
    baseline
  );
  assert.ok(missingCustomErrors.customBranch);

  const validCustomErrors = validateProfileForm(
    {
      ...baseline,
      branchId: OTHER_BRANCH_VALUE,
      customBranch: "Robotics Engineering",
    },
    false,
    baseline
  );
  assert.deepEqual(validCustomErrors, {});
});

test("buildProfilePayload excludes preview-only fields and OTHER_BRANCH_VALUE", () => {
  const baseline = {
    ...EMPTY_PROFILE_FORM,
    enrollmentNumber: "20234001",
    fullName: "Aarav Sharma",
    phone: "9876543210",
    branchId: SAMPLE_BRANCH_ID,
    batchYear: "2027",
    currentSemester: "5",
  };

  const payload = buildProfilePayload(
    {
      ...baseline,
      secondaryEmail: "alt@example.com",
      course: "B.Tech",
      branchId: OTHER_BRANCH_VALUE,
      customBranch: "Biotech Dual Degree",
      currentSemester: "6",
    },
    baseline,
    false
  );

  assert.deepEqual(payload, { currentSemester: 6 });
});

test("computeLiveCompletion accepts valid custom branch", () => {
  const form = {
    enrollmentNumber: "20234001",
    fullName: "Aarav Sharma",
    phone: "9876543210",
    secondaryEmail: "",
    course: "B.Tech",
    branchId: OTHER_BRANCH_VALUE,
    customBranch: "AI & ML",
    batchYear: "2027",
    currentSemester: "5",
  };

  const completion = computeLiveCompletion(form, { missingFields: [] });
  assert.equal(completion.completed, true);
  assert.equal(completion.percentage, 100);
  assert.deepEqual(completion.missingFields, []);
});

test("profile branch choices prioritize CSE, ECE and EE without losing active branch IDs", () => {
  const branches = ["CE", "EE", "ME", "CSE", "ECE"].map((code, id) => ({ code, id }));
  const ordered = orderProfileBranches(branches);
  assert.deepEqual(ordered.map((branch) => branch.code), ["CSE", "ECE", "EE", "CE", "ME"]);
  assert.equal(ordered[1], branches[4]);
  assert.deepEqual(orderProfileBranches([branches[3]]), [branches[3]]);
  assert.deepEqual(orderProfileBranches([]), []);
});
