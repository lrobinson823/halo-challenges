-- AlterTable
ALTER TABLE "challenges" ADD COLUMN     "rematch_of_id" UUID;

-- CreateIndex
CREATE INDEX "challenges_rematch_of_id_idx" ON "challenges"("rematch_of_id");

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_rematch_of_id_fkey" FOREIGN KEY ("rematch_of_id") REFERENCES "challenges"("id") ON DELETE SET NULL ON UPDATE CASCADE;
