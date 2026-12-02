-- CreateEnum
CREATE TYPE "VideoRecordingStatus" AS ENUM ('UPLOADED', 'FAILED', 'PERMISSION_DENIED');

-- CreateTable
CREATE TABLE "VideoRecording" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "sessionStartedAt" TIMESTAMP(3) NOT NULL,
    "sessionEndedAt" TIMESTAMP(3),
    "durationSec" INTEGER,
    "status" "VideoRecordingStatus" NOT NULL,
    "storageKey" TEXT,
    "storageUrl" TEXT,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VideoRecording_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VideoRecording_patientId_createdAt_idx" ON "VideoRecording"("patientId", "createdAt");

-- AddForeignKey
ALTER TABLE "VideoRecording" ADD CONSTRAINT "VideoRecording_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
