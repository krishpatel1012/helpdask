-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "resolvedById" TEXT;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
