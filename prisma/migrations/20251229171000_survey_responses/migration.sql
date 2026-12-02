-- CreateTable
CREATE TABLE "SurveyResponse" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "painScore" INTEGER NOT NULL,
    "itchingScore" INTEGER NOT NULL,
    "headacheScore" INTEGER NOT NULL,
    "fatigueScore" INTEGER NOT NULL,
    "dizzinessScore" INTEGER NOT NULL,
    "otherEffect1Label" TEXT,
    "otherEffect1Score" INTEGER,
    "otherEffect2Label" TEXT,
    "otherEffect2Score" INTEGER,
    "otherEffect3Label" TEXT,
    "otherEffect3Score" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SurveyResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SurveyResponse_patientId_createdAt_idx" ON "SurveyResponse"("patientId", "createdAt");

-- AddForeignKey
ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
