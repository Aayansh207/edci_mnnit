# Coordination Patch: SH-03 Cursor-Based Opening Notification Dispatch

**Owner:** Pravesh (`src/modules/openings/openings.service.js`)  
**Notification Helper Owner:** Shivam (`src/modules/notifications/notifications.service.js`)  
**Goal:** Replace the `take: 500` cap in `transitionOpeningStatus` with cursor-based pagination via `dispatchBatchedNotifications`, preserving existing recipient filters (`ACTIVE` account, `branchId`, `eligibleBatchYears`) and `DRAFT -> PUBLISHED` semantics.

---

## Exact Minimal Patch (`src/modules/openings/openings.service.js`)

### 1. Update import (line 10)
```js
import { dispatchBatchedNotifications } from "@/modules/notifications";
```

### 2. Replace lines 487–516 in `transitionOpeningStatus`
```js
  // Notify targeted active students on initial publish (cursor-paginated, bounded concurrency, non-blocking)
  if (targetStatus === OPENING_STATUSES.PUBLISHED && existing.status === OPENING_STATUSES.DRAFT) {
    try {
      const branchIds = existing.eligibleBranches.map((item) => item.branchId);
      const where = {
        user: { accountStatus: "ACTIVE" },
        ...(branchIds.length > 0 ? { branchId: { in: branchIds } } : {}),
        ...(existing.eligibleBatchYears.length > 0
          ? { batchYear: { in: existing.eligibleBatchYears } }
          : {}),
      };

      await dispatchBatchedNotifications({
        batchSize: 100,
        concurrency: 10,
        fetchBatch: async (cursor, take) => {
          const rows = await prisma.studentProfile.findMany({
            where,
            orderBy: { id: "asc" },
            ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
            take: take + 1,
            select: { id: true, userId: true },
          });
          const hasMore = rows.length > take;
          const items = hasMore ? rows.slice(0, take) : rows;
          return {
            items,
            nextCursor: hasMore ? items[items.length - 1].id : null,
          };
        },
        buildNotification: (student) => ({
          userId: student.userId,
          title: `New Opening: ${updated.title}`,
          message: `${updated.company?.name || "A partner company"} is now accepting applications for ${updated.title}.`,
          type: "OPENING_PUBLISHED",
          entityType: "Opening",
          entityId: updated.id,
        }),
      });
    } catch (notifyError) {
      console.warn("[OPENING_PUBLISH_NOTIFY_WARN]", notifyError);
    }
  }
```

## Notes & Scope Boundaries
- Preserves existing `DRAFT -> PUBLISHED` trigger and `branchId` / `eligibleBatchYears` / `ACTIVE` filters.
- Does **not** claim cross-restart exactly-once delivery (which requires a persisted delivery-attempt table and schema approval from Prabhat, Pravesh, and Aayansh).
