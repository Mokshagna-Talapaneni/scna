-- Add chat quota tracking for admin alerts.
ALTER TABLE "StudySettings" ADD COLUMN "chatQuotaExceededAt" TIMESTAMP(3);
