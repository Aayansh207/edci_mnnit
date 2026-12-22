import assert from "node:assert/strict";
import test from "node:test";
import {
  buildJobDescriptionText,
  mergeRankedCandidates,
} from "../src/modules/ranking/ranking.helpers.js";
import { rankOpeningApplicationsSchema } from "../src/modules/ranking/ranking.validation.js";

test("rankOpeningApplicationsSchema supplies defaults and enforces topK/backend bounds", () => {
  assert.deepEqual(rankOpeningApplicationsSchema.parse(undefined), {
    topK: 10,
    eligibleOnly: false,
    backend: "hybrid",
  });

  const parsed = rankOpeningApplicationsSchema.parse({
    topK: 20,
    eligibleOnly: true,
    backend: "gliner",
  });
  assert.equal(parsed.topK, 20);
  assert.equal(parsed.eligibleOnly, true);
  assert.equal(parsed.backend, "gliner");

  assert.throws(() => rankOpeningApplicationsSchema.parse({ topK: 0 }));
  assert.throws(() => rankOpeningApplicationsSchema.parse({ topK: 101 }));
  assert.throws(() => rankOpeningApplicationsSchema.parse({ backend: "invalid" }));
});

test("buildJobDescriptionText synthesizes structured JD text from Opening fields", () => {
  const jd = buildJobDescriptionText({
    title: "Software Engineer Intern",
    company: { name: "Acme Corp" },
    employmentType: "INTERN",
    workMode: "HYBRID",
    location: "Bengaluru",
    minCgpa: "7.5",
    description: "Build web APIs and frontend features.",
    responsibilities: "Write clean React and Node.js services.",
    qualifications: "Python, TypeScript, SQL",
    additionalInstructions: "2027 batch only.",
  });

  assert.match(jd, /Role: Software Engineer Intern/);
  assert.match(jd, /Company: Acme Corp/);
  assert.match(jd, /Employment Type: INTERN/);
  assert.match(jd, /Minimum CGPA: 7\.5/);
  assert.match(jd, /Qualifications & Requirements\nPython, TypeScript, SQL/);
});

test("mergeRankedCandidates joins ML output back to application metadata cleanly", () => {
  const appsById = new Map([
    [
      "app-uuid-1",
      {
        id: "app-uuid-1",
        studentId: "stu-uuid-1",
        eligibilityStatus: "ELIGIBLE",
        status: "VERIFIED",
        submittedAt: "2026-12-20T10:00:00.000Z",
        student: {
          fullName: "Aarav Mehta",
          enrollmentNumber: "20234001",
          batchYear: 2027,
          branch: { code: "CSE", name: "Computer Science" },
        },
        resume: { title: "SDE Resume" },
      },
    ],
  ]);

  const merged = mergeRankedCandidates(
    [
      {
        rank: 1,
        candidate_id: "app-uuid-1",
        name: "Aarav Mehta",
        final_score: 74.5,
        regression_score: 76.0,
        lambdarank_score: 71.0,
        matched_required_skills: [
          { jd_skill: "Python", resume_skill: "Python", method: "exact", similarity: 1.0 },
        ],
        missing_required_skills: ["Docker"],
        matched_preferred_skills: [],
        missing_preferred_skills: [],
        explanation: "Matched Python; missing Docker.",
      },
    ],
    appsById
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0].applicationId, "app-uuid-1");
  assert.equal(merged[0].enrollmentNumber, "20234001");
  assert.equal(merged[0].branchCode, "CSE");
  assert.equal(merged[0].finalScore, 74.5);
  assert.deepEqual(merged[0].missingRequiredSkills, ["Docker"]);
  assert.ok(merged[0].allowedActions.length > 0);
});
