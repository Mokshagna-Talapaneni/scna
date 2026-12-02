CREATE TYPE "AdminRole" AS ENUM ('ADMIN', 'SUB_ADMIN');
-- Preserve existing administrator access, then default new accounts to least privilege.
ALTER TABLE "AdminUser" ADD COLUMN "role" "AdminRole" NOT NULL DEFAULT 'ADMIN';
ALTER TABLE "AdminUser" ALTER COLUMN "role" SET DEFAULT 'SUB_ADMIN';
ALTER TYPE "VideoRecordingStatus" ADD VALUE 'PENDING';
CREATE TABLE "AuditLog" (
  "id" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "role" "AdminRole" NOT NULL,
  "action" TEXT NOT NULL,
  "target" TEXT NOT NULL,
  "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditLog_timestamp_id_idx" ON "AuditLog"("timestamp", "id");
CREATE INDEX "AuditLog_actor_timestamp_idx" ON "AuditLog"("actor", "timestamp");
CREATE TABLE "LoginThrottle" (
  "key" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedUntil" TIMESTAMP(3),
  CONSTRAINT "LoginThrottle_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "LoginThrottle_lockedUntil_idx" ON "LoginThrottle"("lockedUntil");
