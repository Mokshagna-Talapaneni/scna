BEGIN;
-- Retire account-lock state; rate-limit usage starts with a fresh fixed window.
DROP TABLE "LoginThrottle";
CREATE TABLE "LoginRateLimit" (
 "key" TEXT NOT NULL PRIMARY KEY, "requests" INTEGER NOT NULL DEFAULT 0,
 "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "IdCounter" ("name" TEXT NOT NULL PRIMARY KEY, "value" INTEGER NOT NULL);
-- Lock against simultaneous inserts while determining the starting high-water mark.
LOCK TABLE "Patient" IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO "IdCounter" ("name", "value")
SELECT 'patient', COALESCE(MAX(substring("patientId" FROM 3)::numeric), 0)::integer
FROM "Patient" WHERE "patientId" ~* '^SL[0-9]+$';
COMMIT;
-- Keep Patient.patientId's existing uniqueness constraint and all existing IDs.
