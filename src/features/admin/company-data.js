import { localPage } from "../../lib/pagination.js";
import { companyColumns } from "./table-columns.js";

export function companyChanges(company, values) {
  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => value !== (company[key] ?? "")),
  );
}

export function sampleCompanies(companies, openings) {
  return companies.map((company) => {
    const associated = openings
      .filter((item) => item.companyId === company.id)
      .map((opening) => ({
        ...opening,
        status: opening.status.toUpperCase(),
        employmentType: opening.type,
        workMode: opening.mode,
      }));
    return {
      industry: company.sector,
      location: company.city,
      contactEmail: company.email,
      ...company,
      status: company.active ? "ACTIVE" : "INACTIVE",
      openingsCount: associated.length,
      openings: associated,
    };
  });
}

export function companyPage(companies, query) {
  const { search = "", status } = query.filters;
  return localPage(
    companies.filter(
      (company) =>
        (!status || status === company.status) &&
        [company.name, company.location, company.industry, company.contactPerson].some((value) =>
          value?.toLowerCase().includes(search.toLowerCase()),
        ),
    ),
    query,
    companyColumns,
  );
}

export function acceptingOpening(opening, companies, now = new Date()) {
  return (
    opening.status === "Published" &&
    companies.some((item) => item.id === opening.companyId && item.active) &&
    new Date(opening.deadline + "T23:59:59.999+05:30") >= now
  );
}
