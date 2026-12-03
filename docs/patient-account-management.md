# Patient account management change

Branch: `patient-account-simplification`. This change supersedes the earlier phase documentation about lockout/unlock and manually entered Patient IDs.

## Behavior

- Login has fixed 15-minute rate windows, limited to 10 requests per IP and normalized identity. Every request counts, including successful logins. Rejected requests do not extend the window. There is no account-lock flag, failed-login counter, unlock API or unlock UI. Every server login failure returns HTTP 401 with `Invalid credentials`.
- Vercel's platform-controlled IP header is used in production. Outside Vercel, requests share the existing conservative local IP bucket; untrusted forwarded headers do not bypass limits.
- New patients receive server-generated SL01, SL02, …, SL99, SL100 IDs. Client-supplied IDs are ignored. Counter increment and patient creation share one transaction. The counter row is independent of patient deletion and is never reset by application code. Failed transactions do not issue an ID.
- Login trims and uppercases IDs, preserves case-insensitive legacy-ID access and retains name-based fallback. Inactive patients cannot log in.
- The patient code page prominently displays the exact Patient ID with Copy, one Reset PIN action, and one Deactivate/Reactivate action. Reset PIN uses a blank four-digit password input with numeric keyboard hints and `autoComplete="new-password"`, followed by confirmation. Both roles may perform these actions; server authorization and audit recording are mandatory. Other profile editing remains ADMIN-only. Browser password managers ultimately control whether they honor autocomplete hints.

## Migration

[Migration](../prisma/migrations/20261203120000_patient_accounts/migration.sql) transactionally drops obsolete LoginThrottle data, creates LoginRateLimit and IdCounter, and seeds the patient counter from the highest existing case-insensitive SL followed by digits. With no existing SL IDs, the first generated ID is SL01. Non-SL IDs remain unchanged. The existing Patient.patientId unique constraint remains. Existing migration files are preserved as migration history.

During cutover, stop old/manual ID-writing paths so they cannot introduce SL IDs after the counter is seeded. Apply to a fake-data test database before deployment with `npx prisma migrate deploy`; then regenerate the client. The migration has not been applied here. The counter can preserve issued IDs only from its introduction onward; IDs deleted before this migration cannot be recovered from current Patient rows.

## Validation and manual checklist

Passed: 94 fake-data tests, ESLint, Prisma client generation, and the production build including TypeScript checks. Changes are uncommitted; no push or migration was performed.

Automated checks cover formatting, concurrent creation through a mocked transactional counter, deletion-independent counter retention, ignored client IDs, normalized login, inactive login denial, role/anonymous PIN and status permissions, invalid PINs, and the fixed-window rate budget. PostgreSQL concurrency and migration execution require the checks below; a mocked unit test is not a live database concurrency test.

- [ ] In a fresh fake-data database, create two patients: SL01 and SL02. Confirm IDs and Copy buttons in creation messages and detail pages.
- [ ] Create from two staff sessions simultaneously. Confirm different IDs and a single durable counter increment per created patient.
- [ ] Seed a pre-migration fake SL99 and non-SL ID. Apply migration: next ID is SL100; legacy ID is unchanged. Delete the highest issued test patient; the next creation does not reuse its ID.
- [ ] Send a forged patientId in the creation JSON: it is ignored.
- [ ] As ADMIN and SUB_ADMIN, reset a fake patient's PIN (including a leading-zero PIN), confirm, and log in using the new PIN. Verify success includes the exact ID and AuditLog records RESET_PIN. Reject anonymous calls, whitespace, letters, numbers of the wrong length and non-string PINs.
- [ ] Deactivate with confirmation; login fails. Reactivate with confirmation; login succeeds. Verify both roles and audit entries. Attempts to send profile fields to the status-only endpoint fail.
- [ ] Log in with `SL01`, `sl01`, and `  sl01  `, then test a fake legacy ID and name fallback. Inactive and ambiguous matches fail generically.
- [ ] Make 11 requests in one rate window: the excess request fails with the same 401/message. Verify the window expires naturally, rejected requests do not extend it, and success does not reset usage.
- [ ] Confirm no Unlock navigation, button, screen or API remains. Old historical phase documents do not describe current behavior.
- [ ] Keyboard-test dialogs, Escape/cancel, confirmation, leading-zero entry and clipboard-denied fallback.

The complete source diff and file list follow below. No live participant data or provider calls were used.

## Changed files

[Complete diff](./patient-account-management.patch)

- Add [prisma/migrations/20261203120000_patient_accounts/migration.sql](<../prisma/migrations/20261203120000_patient_accounts/migration.sql>).
- Modify [prisma/schema.prisma](<../prisma/schema.prisma>).
- Modify [src/app/admin/(protected)/codes/[id]/page.tsx](<../src/app/admin/(protected)/codes/[id]/page.tsx>).
- Modify [src/app/admin/(protected)/codes/page.tsx](<../src/app/admin/(protected)/codes/page.tsx>).
- Delete [src/app/admin/(protected)/security/layout.tsx](<../src/app/admin/(protected)/security/layout.tsx>).
- Delete [src/app/admin/(protected)/security/page.tsx](<../src/app/admin/(protected)/security/page.tsx>).
- Modify [src/app/api/admin/login/route.ts](<../src/app/api/admin/login/route.ts>).
- Modify [src/app/api/admin/patients/[id]/reset-pin/route.ts](<../src/app/api/admin/patients/[id]/reset-pin/route.ts>).
- Modify [src/app/api/admin/patients/[id]/route.ts](<../src/app/api/admin/patients/[id]/route.ts>).
- Add [src/app/api/admin/patients/[id]/status/route.ts](<../src/app/api/admin/patients/[id]/status/route.ts>).
- Modify [src/app/api/admin/patients/route.ts](<../src/app/api/admin/patients/route.ts>).
- Delete [src/app/api/admin/unlock/route.ts](<../src/app/api/admin/unlock/route.ts>).
- Modify [src/app/api/patient/login/route.ts](<../src/app/api/patient/login/route.ts>).
- Modify [src/app/login/page.tsx](<../src/app/login/page.tsx>).
- Modify [src/components/AdminLogoutBar.tsx](<../src/components/AdminLogoutBar.tsx>).
- Add [src/components/PatientAccountControls.tsx](<../src/components/PatientAccountControls.tsx>).
- Modify [src/lib/login-security.ts](<../src/lib/login-security.ts>).
- Add [src/lib/patient-id.ts](<../src/lib/patient-id.ts>).
- Add [tests/patient-accounts.test.cjs](<../tests/patient-accounts.test.cjs>).
- Modify [tests/phase1-security.test.cjs](<../tests/phase1-security.test.cjs>).
