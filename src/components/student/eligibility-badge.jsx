"use client";

import { Badge } from "@/components/shared/recruitment-ui";
import {
  statusLabel,
  getApplicationStatusTone,
  getEligibilityTone,
} from "@/features/student/recruitment-utils";

export function EligibilityBadge({ status }) {
  return (
    <Badge tone={getEligibilityTone(status)}>
      {statusLabel(status || "NOT EVALUATED")}
    </Badge>
  );
}

export function ApplicationStatusBadge({ status }) {
  return (
    <Badge tone={getApplicationStatusTone(status)}>
      {statusLabel(status || "SUBMITTED")}
    </Badge>
  );
}
