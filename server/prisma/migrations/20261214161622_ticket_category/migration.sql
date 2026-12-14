-- CreateEnum
CREATE TYPE "TicketCategory" AS ENUM ('GeneralQuestion', 'TechnicalQuestion', 'RefundRequest');

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "category" "TicketCategory";

-- CreateIndex
CREATE INDEX "ticket_category_idx" ON "ticket"("category");
