-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "resolvedAt" TIMESTAMP(3);

-- Backfill: tickets already Resolved / Closed were resolved at their last update, at the latest.
UPDATE "ticket" SET "resolvedAt" = "updatedAt" WHERE "status" IN ('Resolved', 'Closed');
