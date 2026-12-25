import { FIELD_LABELS } from "./profile-utils.js";
import { ACADEMICS_PATH } from "./navigation.js";

// Application attachments are handled at Apply, independently of the academic import.
export function dashboardSetup(completion) {
  const missing = completion.missingFields ?? [];
  const personal = missing.filter((field) => field !== "academics");
  const hasAcademics = !missing.includes("academics");
  const profileReady = completion.completed && personal.length === 0 && hasAcademics;
  const percentage = Math.min(100, Math.max(0, Number(completion.percentage) || 0));

  const steps = [
    { label: "Personal details", href: "/student/profile", done: personal.length === 0 },
    { label: "Academics & résumé", href: ACADEMICS_PATH, done: hasAcademics },
  ];

  let message;
  if (personal.length > 0) {
    message = percentage === 0
      ? "Create your profile to start exploring opportunities."
      : `Complete your personal details. Missing fields include ${personal.map((field) => FIELD_LABELS[field] ?? field).join(", ")}.`;
  } else if (!hasAcademics) {
    message = "Save at least one academic record to complete your profile.";
  } else if (!profileReady) {
    message = "Check your profile for any remaining requirements.";
  }

  return { percentage, steps, message, ready: profileReady };
}
