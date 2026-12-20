import test from "node:test";
import assert from "node:assert/strict";
import { createSampleService } from "../src/features/admin/sample-service.js";
import { acceptingOpening, companyChanges, companyPage } from "../src/features/admin/company-data.js";
import { updateCompanySchema } from "../src/modules/companies/companies.validation.js";

test("company changes preserve omitted fields and allow explicitly clearing an optional field", () => {
  const changes = companyChanges(
    { name: "Orbit", website: "https://example.com", adminNotes: "Private" },
    { name: "Orbit", website: "" },
  );
  assert.deepEqual(updateCompanySchema.parse(changes), { website: null });
});

test("company status affects dashboard availability but preserves openings and applications", () => {
  const service = createSampleService("preview", { getItem: () => null, setItem: () => {} });
  const initial = service.load();
  const id = initial.companies[0].id;
  const opening = initial.openings[0];
  const toggle = (active) =>
    service.mutate({ type: "upsert", section: "companies", id, fields: { active } }).data;
  const inactive = toggle(false);
  assert.equal(acceptingOpening(opening, inactive.companies), false);
  assert.deepEqual(inactive.applications, initial.applications);
  assert.equal(
    companyPage(inactive.companies, { filters: { search: "orbit", status: "INACTIVE" } }).items[0]
      .openings[0].id,
    opening.id,
  );
  assert.equal(acceptingOpening(opening, toggle(true).companies), true);
});
