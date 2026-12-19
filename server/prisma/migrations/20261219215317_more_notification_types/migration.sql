-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "notification_type" ADD VALUE 'challenge_received';
ALTER TYPE "notification_type" ADD VALUE 'challenge_accepted';
ALTER TYPE "notification_type" ADD VALUE 'challenge_declined';
ALTER TYPE "notification_type" ADD VALUE 'challenge_cancelled';
ALTER TYPE "notification_type" ADD VALUE 'friend_request';
ALTER TYPE "notification_type" ADD VALUE 'friend_accepted';
