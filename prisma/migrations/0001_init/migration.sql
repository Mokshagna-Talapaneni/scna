-- Enums
CREATE TYPE "CodeStatus" AS ENUM ('AVAILABLE', 'ASSIGNED', 'USED', 'INACTIVE');
CREATE TYPE "CodeAssignmentStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'REDEEMED', 'CANCELLED');
CREATE TYPE "AssignmentMode" AS ENUM ('SEQUENTIAL', 'RANDOM');
CREATE TYPE "PatientStatus" AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE "ActivityType" AS ENUM ('LOGIN', 'CODE_ASSIGNED', 'SESSION_COMPLETE');
CREATE TYPE "ChatRole" AS ENUM ('user', 'assistant');

-- Patient table
CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "firstName" TEXT,
    "lastName" TEXT,
    "dob" TIMESTAMP(3) NOT NULL,
    "pinHash" TEXT NOT NULL,
    "status" "PatientStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

-- Admin user table
CREATE TABLE "AdminUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminUser_pkey" PRIMARY KEY ("id")
);

-- Study settings (singleton row)
CREATE TABLE "StudySettings" (
    "id" TEXT NOT NULL,
    "assignmentMode" "AssignmentMode" NOT NULL DEFAULT 'SEQUENTIAL',
    "timezone" TEXT NOT NULL DEFAULT 'America/Phoenix',
    "lowCodeThreshold" INTEGER NOT NULL DEFAULT 3,
    "inactiveDaysThreshold" INTEGER NOT NULL DEFAULT 7,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StudySettings_pkey" PRIMARY KEY ("id")
);

-- Stimulation codes (per patient)
CREATE TABLE "StimulationCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT,
    "status" "CodeStatus" NOT NULL DEFAULT 'AVAILABLE',
    "sequenceOrder" INTEGER,
    "patientId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StimulationCode_pkey" PRIMARY KEY ("id")
);

-- Code assignments (per day)
CREATE TABLE "CodeAssignment" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "codeId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedFor" TIMESTAMP(3) NOT NULL,
    "redeemedAt" TIMESTAMP(3),
    "status" "CodeAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "modeUsed" "AssignmentMode",
    CONSTRAINT "CodeAssignment_pkey" PRIMARY KEY ("id")
);

-- Contact settings (study team email/phone)
CREATE TABLE "ContactSettings" (
    "id" TEXT NOT NULL,
    "studyEmail" TEXT NOT NULL,
    "studyPhone" TEXT NOT NULL,
    "assignmentMode" "AssignmentMode" NOT NULL DEFAULT 'SEQUENTIAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContactSettings_pkey" PRIMARY KEY ("id")
);

-- Contact messages
CREATE TABLE "ContactMessage" (
    "id" TEXT NOT NULL,
    "patientId" TEXT,
    "message" TEXT NOT NULL,
    "deliveredEmail" BOOLEAN NOT NULL DEFAULT false,
    "deliveredSms" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "studyEmail" TEXT,
    "studyPhone" TEXT,
    CONSTRAINT "ContactMessage_pkey" PRIMARY KEY ("id")
);

-- Outbound messages
CREATE TABLE "OutboundMessage" (
    "id" TEXT NOT NULL,
    "adminId" TEXT,
    "patientId" TEXT,
    "body" TEXT NOT NULL,
    "providerMessageId" TEXT,
    "delivered" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OutboundMessage_pkey" PRIMARY KEY ("id")
);

-- Chat logs
CREATE TABLE "ChatLog" (
    "id" TEXT NOT NULL,
    "patientId" TEXT,
    "role" "ChatRole" NOT NULL,
    "content" TEXT NOT NULL,
    "page" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChatLog_pkey" PRIMARY KEY ("id")
);

-- Patient activities (login, code assigned, session complete)
CREATE TABLE "PatientActivity" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "type" "ActivityType" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PatientActivity_pkey" PRIMARY KEY ("id")
);

-- Indexes and uniques
CREATE UNIQUE INDEX "Patient_patientId_key" ON "Patient"("patientId");
CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");
CREATE UNIQUE INDEX "StimulationCode_patientId_code_key" ON "StimulationCode"("patientId", "code");
CREATE UNIQUE INDEX "CodeAssignment_patientId_assignedFor_key" ON "CodeAssignment"("patientId", "assignedFor");
CREATE INDEX "CodeAssignment_patientId_idx" ON "CodeAssignment"("patientId");
CREATE INDEX "CodeAssignment_codeId_idx" ON "CodeAssignment"("codeId");
CREATE INDEX "ContactMessage_patientId_createdAt_idx" ON "ContactMessage"("patientId", "createdAt");
CREATE INDEX "OutboundMessage_patientId_idx" ON "OutboundMessage"("patientId");
CREATE INDEX "OutboundMessage_adminId_idx" ON "OutboundMessage"("adminId");
CREATE INDEX "ChatLog_patientId_createdAt_idx" ON "ChatLog"("patientId", "createdAt");
CREATE INDEX "PatientActivity_patientId_createdAt_idx" ON "PatientActivity"("patientId", "createdAt");

-- Foreign keys
ALTER TABLE "StimulationCode" ADD CONSTRAINT "StimulationCode_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CodeAssignment" ADD CONSTRAINT "CodeAssignment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CodeAssignment" ADD CONSTRAINT "CodeAssignment_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "StimulationCode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContactMessage" ADD CONSTRAINT "ContactMessage_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OutboundMessage" ADD CONSTRAINT "OutboundMessage_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OutboundMessage" ADD CONSTRAINT "OutboundMessage_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ChatLog" ADD CONSTRAINT "ChatLog_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PatientActivity" ADD CONSTRAINT "PatientActivity_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
