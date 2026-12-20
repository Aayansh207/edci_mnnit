// Sample transitions exercise the review UI until allowed actions come from the API.
const reviewActions = ["Verify", "Flag for review", "Reject", "Hold"];
const actions = {
  Submitted: reviewActions,
  "Under review": ["Verify", "Reject", "Hold"],
  "Needs review": ["Verify", "Reject", "Hold"],
  Verified: ["Shortlist", "Flag for review", "Reject", "Hold"],
  Shortlisted: ["Move to interview", "Reject", "Hold"],
  "On hold": ["Verify", "Reject", "Flag for review"],
  Interview: ["Select", "Reject"],
  "Interview completed": ["Select", "Reject", "Hold"],
  Rejected: [],
  Selected: [],
};
const statuses = {
  Verify: "Verified",
  "Flag for review": "Under review",
  Shortlist: "Shortlisted",
  Reject: "Rejected",
  Hold: "On hold",
  "Move to interview": "Interview",
  Select: "Selected",
};
export function availableActions(application) {
  return actions[application.status] || [];
}

export function reviewBatch(applications, ids, action, date, remarks = "") {
  const results = [];
  const updated = applications.map((app) => {
    if (!ids.includes(app.id)) return app;
    let failure = "";
    if (!availableActions(app).includes(action)) failure = "Unavailable for status " + app.status;
    else if (["Verify", "Shortlist"].includes(action) && app.eligibility !== "Eligible")
      failure = "Eligibility is pending";
    const status = statuses[action];
    results.push({ id: app.id, name: app.name, failure, status: failure ? app.status : status });
    if (failure) return app;
    return {
      ...app,
      status,
      ...(action === "Flag for review" && {
        eligibility: "Pending",
        reason: "Eligibility flagged for review.",
      }),
      history: [...app.history, { status, date, ...(remarks && { remarks }) }],
    };
  });
  return { updated, results };
}
