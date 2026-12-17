// Sample transitions exercise the review UI until allowed actions come from the API.
const reviewActions = ["Verify", "Flag for review", "Reject", "Hold"];
const actions = {
  Submitted: reviewActions,
  "Needs review": ["Verify", "Reject", "Hold"],
  Verified: ["Shortlist", "Flag for review", "Reject", "Hold"],
  Shortlisted: ["Move to interview", "Reject", "Hold"],
  "On hold": ["Verify", "Reject", "Flag for review"],
  Interview: ["Select", "Reject"],
  Rejected: [],
  Selected: [],
};
const statuses = {
  Verify: "Verified",
  "Flag for review": "Needs review",
  Shortlist: "Shortlisted",
  Reject: "Rejected",
  Hold: "On hold",
  "Move to interview": "Interview",
  Select: "Selected",
};
export function availableActions(application) {
  return actions[application.status] || [];
}

export function reviewBatch(applications, ids, action, date) {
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
    return { ...app, status, history: [...app.history, { status, date }] };
  });
  return { updated, results };
}
