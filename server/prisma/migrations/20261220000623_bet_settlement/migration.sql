-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "notification_type" ADD VALUE 'bet_paid';
ALTER TYPE "notification_type" ADD VALUE 'bet_confirmed';

-- AlterTable
ALTER TABLE "challenges" ADD COLUMN     "bet_confirmed_at" TIMESTAMPTZ,
ADD COLUMN     "bet_paid_at" TIMESTAMPTZ;
