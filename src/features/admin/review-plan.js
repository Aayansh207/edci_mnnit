export function actionsFor(row) {
  return (row.allowedActions ?? []).map((item) =>
    typeof item === "string" ? { action: item, label: item } : item,
  );
}
export function planReview(records, action) {
  return records.map((row) => {
    const skip = !actionsFor(row).some((item) => item.action === action);
    const pending =
      ["VERIFY", "SHORTLIST", "Verify", "Shortlist"].includes(action) &&
      (row.eligibilityStatus ?? row.eligibility)?.toUpperCase() !== "ELIGIBLE";
    return {
      id: row.id,
      name: row.student?.fullName ?? row.name ?? row.id,
      status: row.status,
      skip,
      warning: skip ? "Skipped for this status" : pending ? "Eligibility requires review" : "",
    };
  });
}
export function retryTargets(results) {
  return results
    .filter((item) => item.success === false && !item.skipped)
    .map((item) => item.applicationId);
}
export function eligibilityExplanation(status) {
  return status === "ELIGIBLE"
    ? "All configured eligibility rules satisfied."
    : "No further eligibility details were provided.";
}
export function resumeExpired(expiry, now = Date.now()) {
  return Boolean(expiry) && !(Date.parse(expiry) > now);
}
