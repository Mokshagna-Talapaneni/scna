ALTER TYPE "ActivityType" ADD VALUE 'RECORDING_FAILED';
ALTER TYPE "ActivityType" ADD VALUE 'CONSENT_GIVEN';
ALTER TYPE "ActivityType" ADD VALUE 'ALERT_SENT';
ALTER TABLE "CodeAssignment" ADD COLUMN "sessionStartedAt" TIMESTAMP(3), ADD COLUMN "stimulationStartedAt" TIMESTAMP(3), ADD COLUMN "sessionCompletedAt" TIMESTAMP(3);
-- Retain existing StudySettings assignmentMode; do not replace it with the obsolete contact field.
ALTER TABLE "ContactSettings" DROP COLUMN "assignmentMode";
ALTER TABLE "ContactMessage" ADD COLUMN "emailError" TEXT, ADD COLUMN "smsError" TEXT;
CREATE TYPE "ConsentKind" AS ENUM ('STUDY', 'VIDEO');
CREATE TABLE "ConsentRecord" (
  "id" TEXT NOT NULL PRIMARY KEY, "patientId" TEXT NOT NULL, "codeAssignmentId" TEXT NOT NULL,
  "kind" "ConsentKind" NOT NULL, "version" TEXT NOT NULL, "choice" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConsentRecord_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ConsentRecord_codeAssignmentId_fkey" FOREIGN KEY ("codeAssignmentId") REFERENCES "CodeAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ConsentRecord_codeAssignmentId_kind_key" ON "ConsentRecord"("codeAssignmentId", "kind");
CREATE INDEX "ConsentRecord_patientId_createdAt_idx" ON "ConsentRecord"("patientId", "createdAt");
-- Do not invent historical session timestamps or discard existing surveys.
