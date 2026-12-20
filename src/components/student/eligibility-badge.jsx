"use client";

import { Badge } from "@/components/shared/recruitment-ui";
import {
  formatEnumLabel,
  getApplicationStatusTone,
  getEligibilityTone,
} from "@/features/student/recruitment-utils";

export function EligibilityBadge({ status }) {
  return (
    <Badge tone={getEligibilityTone(status)}>
      {formatEnumLabel(status, "NOT EVALUATED")}
    </Badge>
  );
}

export function ApplicationStatusBadge({ status }) {
  return (
    <Badge tone={getApplicationStatusTone(status)}>
      {formatEnumLabel(status, "SUBMITTED")}
    </Badge>
  );
}
