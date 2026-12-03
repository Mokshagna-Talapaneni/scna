# Patient ID and PIN login

Branch: `patient-id-pin-login`. Patient login now uses Patient ID + 4-digit PIN only. DOB stays on Patient; Create Patient, admin pages and admin login behavior are unchanged.

## Changes

- Patient ID is trimmed and queried case-insensitively. Name fallback and DOB comparison are removed. Ambiguous legacy IDs differing only by case fail with the same generic credential error.
- Invalid/missing input returns 400, `Enter your Patient ID and 4-digit PIN.` Unknown IDs, inactive accounts and incorrect PINs return identical 401 responses, `Invalid Patient ID or PIN.` Well-formed requests exceeding the failure budget return the requested 429 message; malformed input returns 400.
- AUTH_SECRET remains required. Successful authentication retains lastLoginAt, LOGIN activity, assignment handling and the signed assignment-bound cookie. The assignment helper alone logs CODE_ASSIGNED, once when it allocates a code; repeated login to an existing assignment does not fabricate another assignment event.
- LoginAttempt stores two records per attempt: normalized ID and first x-forwarded-for IP, with success and server time. Only failures count in the rolling 15-minute window (10 per ID, 30 per IP). Blocked/invalid attempts are also recorded as failures. Waiting 15 minutes without further failures expires the budget automatically; there is no account lock or unlock workflow. Rows older than 24 hours are pruned whenever login runs.
- The count/check/credential verification/record transaction serializes matching ID/IP keys using advisory locks, preventing simultaneous requests from racing the thresholds. Production routing must supply trustworthy x-forwarded-for values; the app uses the requested first forwarded IP, with `unknown` as the shared fallback.
- The page has only ID and PIN, the supplied intro/placeholder, autocomplete disabled, numeric PIN constraints, a disabled busy button and server error display. Successful navigation replaces the route with /consent.
- The local-only fake seed prints the requested ID/PIN line without DOB. Production seeding remains disabled. No seed was executed during this change.

## Migration

Apply [20261203130000_patient_login_attempts/migration.sql](../prisma/migrations/20261203130000_patient_login_attempts/migration.sql) after existing migrations. It adds LoginAttempt and the `(key, createdAt)` index only. Patient.dob and the admin rate-limiting table remain intact. Run `npx prisma migrate deploy` against a disposable fake-data database first, then regenerate the client. No database migration was applied here.

## Validation

99 fake-data tests pass; ESLint passes. Tests exercise the real route and rolling-limit helper with mocked database/provider boundaries. PostgreSQL advisory-lock concurrency and migration execution still require the manual checks below. The production build, including TypeScript checks, passes.

## Manual test checklist

- [ ] Apply the migration to a disposable PostgreSQL database. Confirm DOB is retained and LoginAttempt has the requested index.
- [ ] Create an ACTIVE fake patient with a known four-digit PIN and available session codes. Login without DOB; confirm cookie, lastLoginAt, LOGIN and one allocation-owned CODE_ASSIGNED event.
- [ ] Login with lowercase and surrounding whitespace. Include correct, incorrect and malformed `dob` values; behavior must be identical to omitting DOB.
- [ ] Unknown ID, full name, wrong PIN and inactive account return identical 401 bodies. No name/DOB matching occurs.
- [ ] Missing ID and PINs with fewer/more than four digits, letters, spaces or non-string values return the exact 400 message even if earlier attempts exhausted the failure budget.
- [ ] Submit ten wrong PINs for one ID, varying IPs. The next request returns the exact 429 message. Submit thirty failures from one IP across distinct IDs; the next returns 429. Repeat in parallel against PostgreSQL to validate the serialization boundary.
- [ ] Inspect both attempt keys and success flags. Successful logins do not consume failure budget. Advance fake timestamps beyond 15 minutes and confirm login is allowed; rows older than 24 hours are removed on the next login.
- [ ] Verify PIN masking, numeric keyboard, autocomplete attributes, busy-state disabling, 429 display and Back behavior after login.
- [ ] Run the fake local seed with explicit fake credentials: its patient login line has ID and PIN only. Never run it against participant data.
- [ ] Confirm Create Patient/admin pages and admin login still work unchanged.

## Changed files

[Complete diff](./patient-id-pin-login.patch)

- Modify [Neuromodulation_Technical_Handover.md](<../Neuromodulation_Technical_Handover.md>).
- Modify [README.md](<../README.md>).
- Add [prisma/migrations/20261203130000_patient_login_attempts/migration.sql](<../prisma/migrations/20261203130000_patient_login_attempts/migration.sql>).
- Modify [prisma/schema.prisma](<../prisma/schema.prisma>).
- Modify [prisma/seed.js](<../prisma/seed.js>).
- Modify [src/app/api/patient/login/route.ts](<../src/app/api/patient/login/route.ts>).
- Modify [src/app/login/page.tsx](<../src/app/login/page.tsx>).
- Add [src/lib/patient-login-attempts.ts](<../src/lib/patient-login-attempts.ts>).
- Modify [tests/patient-accounts.test.cjs](<../tests/patient-accounts.test.cjs>).
- Add [tests/patient-id-pin-login.test.cjs](<../tests/patient-id-pin-login.test.cjs>).
- Modify [tests/phase1-security.test.cjs](<../tests/phase1-security.test.cjs>).
