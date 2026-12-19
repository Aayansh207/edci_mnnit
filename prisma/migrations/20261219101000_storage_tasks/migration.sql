CREATE TABLE "storage_tasks" (
    "id" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "studentId" UUID,
    "metadata" JSONB,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "storage_tasks_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "storage_tasks_storageKey_key" ON "storage_tasks"("storageKey");
CREATE INDEX "storage_tasks_dueAt_idx" ON "storage_tasks"("dueAt");
