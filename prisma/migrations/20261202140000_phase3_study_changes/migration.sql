-- Nullable only to preserve historical surveys without inventing a burning answer.
ALTER TABLE "SurveyResponse" ADD COLUMN "burningScore" INTEGER,
 ADD COLUMN "alertPayload" JSONB, ADD COLUMN "alertDispatchPending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_burning_range" CHECK ("burningScore" IS NULL OR "burningScore" BETWEEN 0 AND 10);
CREATE TABLE "PreTreatmentSurvey" (
 "id" TEXT NOT NULL PRIMARY KEY, "patientId" TEXT NOT NULL, "codeAssignmentId" TEXT NOT NULL,
 "kssScore" INTEGER NOT NULL CHECK ("kssScore" BETWEEN 1 AND 9), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "PreTreatmentSurvey_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "PreTreatmentSurvey_codeAssignmentId_fkey" FOREIGN KEY ("codeAssignmentId") REFERENCES "CodeAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PreTreatmentSurvey_codeAssignmentId_key" ON "PreTreatmentSurvey"("codeAssignmentId");
CREATE INDEX "PreTreatmentSurvey_patientId_createdAt_idx" ON "PreTreatmentSurvey"("patientId", "createdAt");
CREATE TABLE "AlertSettings" (
 "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default-alert-settings', "threshold" INTEGER NOT NULL DEFAULT 7 CHECK ("threshold" BETWEEN 1 AND 10),
 "recipients" TEXT[] NOT NULL DEFAULT ARRAY['clee33@arizona.edu','mokshatalapaneni@arizona.edu']::TEXT[], "updatedAt" TIMESTAMP(3) NOT NULL
);
INSERT INTO "AlertSettings" ("id", "updatedAt") VALUES ('default-alert-settings', CURRENT_TIMESTAMP);
CREATE TYPE "AlertStatus" AS ENUM ('NEW','ACKNOWLEDGED','RESOLVED');
CREATE TYPE "AlertDeliveryStatus" AS ENUM ('PENDING','SENDING','SENT','FAILED');
CREATE TABLE "AdverseEventAlert" (
 "id" TEXT NOT NULL PRIMARY KEY, "patientId" TEXT NOT NULL, "codeAssignmentId" TEXT NOT NULL, "surveyResponseId" TEXT NOT NULL,
 "item" TEXT NOT NULL, "score" INTEGER NOT NULL CHECK ("score" BETWEEN 0 AND 10), "threshold" INTEGER NOT NULL, "recipients" TEXT[] NOT NULL, "timezone" TEXT NOT NULL,
 "patientIdentifier" TEXT NOT NULL, "occurredAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "status" "AlertStatus" NOT NULL DEFAULT 'NEW',
 "acknowledgedBy" TEXT, "acknowledgedAt" TIMESTAMP(3), "acknowledgementNotes" TEXT, "resolvedBy" TEXT, "resolvedAt" TIMESTAMP(3), "resolutionNotes" TEXT,
 "deliveryStatus" "AlertDeliveryStatus" NOT NULL DEFAULT 'PENDING', "deliveryError" TEXT, "deliveryAttemptId" TEXT, "deliveryClaimedAt" TIMESTAMP(3),
 "deliveryAttempts" INTEGER NOT NULL DEFAULT 0, "sentAt" TIMESTAMP(3), "providerMessageId" TEXT,
 CONSTRAINT "AdverseEventAlert_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "AdverseEventAlert_codeAssignmentId_fkey" FOREIGN KEY ("codeAssignmentId") REFERENCES "CodeAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "AdverseEventAlert_surveyResponseId_fkey" FOREIGN KEY ("surveyResponseId") REFERENCES "SurveyResponse"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AdverseEventAlert_surveyResponseId_item_key" ON "AdverseEventAlert"("surveyResponseId", "item");
CREATE INDEX "AdverseEventAlert_status_createdAt_idx" ON "AdverseEventAlert"("status", "createdAt");
CREATE INDEX "AdverseEventAlert_deliveryStatus_deliveryClaimedAt_idx" ON "AdverseEventAlert"("deliveryStatus", "deliveryClaimedAt");
CREATE INDEX "AdverseEventAlert_patientId_createdAt_idx" ON "AdverseEventAlert"("patientId", "createdAt");
