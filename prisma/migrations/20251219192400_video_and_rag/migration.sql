-- DropForeignKey
ALTER TABLE "VideoRecording" DROP CONSTRAINT "VideoRecording_patientId_fkey";

-- AlterTable
ALTER TABLE "KnowledgeDocument" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AddForeignKey
ALTER TABLE "VideoRecording" ADD CONSTRAINT "VideoRecording_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
