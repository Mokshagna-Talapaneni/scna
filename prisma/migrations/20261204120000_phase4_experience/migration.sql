ALTER TABLE "CodeAssignment" ADD COLUMN "instructionStep" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "instructionsCompletedAt" TIMESTAMP(3);
ALTER TABLE "CodeAssignment" ADD CONSTRAINT "CodeAssignment_instructionStep_range" CHECK ("instructionStep" BETWEEN 0 AND 10);
ALTER TABLE "VideoRecording" ADD COLUMN "uploadRequestId" TEXT;
CREATE UNIQUE INDEX "VideoRecording_uploadRequestId_key" ON "VideoRecording"("uploadRequestId");
CREATE TABLE "PlannedSession" (
 "id" TEXT NOT NULL PRIMARY KEY, "patientId" TEXT NOT NULL, "plannedFor" DATE NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "PlannedSession_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PlannedSession_patientId_plannedFor_key" ON "PlannedSession"("patientId", "plannedFor");
-- Do not invent historical instruction completion times or expected study dates.
