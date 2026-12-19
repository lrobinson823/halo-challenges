-- AlterEnum
ALTER TYPE "points_reason" ADD VALUE 'admin_grant';

-- AlterTable
ALTER TABLE "challenges" ADD COLUMN     "bet_points" INTEGER;

-- AlterTable
ALTER TABLE "points_entries" ADD COLUMN     "challenge_id" UUID;

-- AddForeignKey
ALTER TABLE "points_entries" ADD CONSTRAINT "points_entries_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "challenges"("id") ON DELETE SET NULL ON UPDATE CASCADE;
