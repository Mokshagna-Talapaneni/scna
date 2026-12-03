# Phase 2 — Correctness

Branch: `phase-2-correctness`, based on Phase 1. Local changes only; no push, deployment, live service request, or database migration.

## Scope and files

Patient assignment/session helpers and signed claims; patient login, code, survey, consent, session, chat, recording and contact APIs; consent/camera/instructions/survey pages and server layouts; patient session hook; recording completion coordination; admin session/history displays and contact-failure summary; Prisma schema/seed/migration; focused fake-data tests. The exact file manifest and complete diff follow below.

## Changes

- Sessions are bound to an assignment ID, including when a session crosses midnight. Existing cookies without this claim must sign in again. Server page guards and API checks reject inactive/finished sessions. Back/forward cache and tab re-entry trigger another server check.
- Server-set start, stimulation and completion timestamps are separate from the assigned calendar date. First instruction visit sets start once; entering Step 10 sets stimulation once; successful survey commit sets completion. Historical times remain unknown rather than being fabricated. Admin tables and exports expose actual times in StudySettings.timezone.
- Assignment and refresh transactions serialize per patient using a PostgreSQL advisory transaction lock, then conditionally claim an AVAILABLE code. Refresh includes the expected old code ID so simultaneous/retried refreshes cannot consume multiple codes. Finished sessions and stimulation already started cannot refresh codes.
- Survey creation, code redemption, completion time and one SESSION_COMPLETE activity happen inside one locked transaction. Existing survey is checked before any mutation; valid retries return success without another completion record. Historical duplicate surveys are preserved and treated as already submitted; no destructive cleanup or arbitrary uniqueness cutoff is used.
- Successful survey responses expire the patient cookie. The browser replaces the route with /exit only after success. Errors retain the form and provide retry. Navigation in the patient flow uses replace. Validated survey wording is preserved. Required answers have no default; optional effects are either a complete description/score pair or absent.
- Study/video consent is stored per session with server-selected version, timestamp and explicit choice. The requested IRB placeholders are used verbatim. Choices are initially unselected; consent records are immutable after submission (identical retries succeed). Updating approved text/version or changing a submitted choice needs a deliberate study-team workflow; no IRB text was invented.
- Video capture uses server consent, not localStorage. Upload finishes or reports failure before navigation to the survey, avoiding cookie expiry during a pending upload. Failed/denied captures use RECORDING_FAILED, not SESSION_COMPLETE.
- AssignmentMode is removed from ContactSettings and retained in StudySettings. Historical CodeAssignment.modeUsed remains provenance, not a competing configuration source.
- Contact messages persist channel results separately. One accepted channel is sufficient for success; missing configuration/provider failures do not prevent attempting the other channel. Admin home flags failed/pending channels. “Sent” means provider acceptance, not a confirmed delivery receipt.
- Activity enums now include RECORDING_FAILED, CONSENT_GIVEN and ALERT_SENT (used by Phase 3 alert delivery).

## Migration

Apply [Phase 2 migration](../prisma/migrations/20261202130000_phase2_correctness/migration.sql) after Phase 1 in a disposable fake-data database first. It adds nullable timestamps, ConsentRecord/ConsentKind, contact delivery-error fields and activity types, and removes only the obsolete ContactSettings.assignmentMode column. It preserves StudySettings' configured assignment mode and existing survey/recording data. No migration was applied during implementation.

## Manual checklist — fake data only

- [ ] Apply the migration to disposable PostgreSQL. Existing settings remain unchanged; historical timestamp fields are null.
- [ ] Submit concurrent login/code requests for one fake patient. One assignment/code is claimed for the study day, one assignment activity is recorded, and no uniqueness error leaks to the UI.
- [ ] Send concurrent refresh requests with the same old code ID. Exactly one replacement is consumed. A refresh after stimulation or completion fails.
- [ ] Complete consent and video consent with explicit choices. Verify stored version/choice/server time; identical retries add no records; direct navigation without prerequisites redirects. Verify No never starts recording.
- [ ] Open/refresh instructions: start time is set once. Reach Step 10 normally and via the existing shortcut: stimulation time is set once. Check Phoenix times near UTC midnight.
- [ ] Fail survey persistence in the disposable environment: no redemption or completion log, form remains visible with retry. Retry successfully: one survey and one completion activity, cookie expires and route becomes /exit.
- [ ] Submit duplicate/concurrent survey requests; no second survey/completion occurs. Retry a session containing a historical survey; no new data is created.
- [ ] Use Back/Forward, refresh or direct patient URLs after completion; protected pages redirect to /login and APIs reject the completed assignment. An ongoing session crossing midnight remains bound to its original assignment.
- [ ] Allow recording and finish instructions: wait for upload confirmation/failure before the survey. Simulate permission denial and upload failure and verify RECORDING_FAILED only.
- [ ] Test email success/SMS failure, SMS success/email failure, both failures and missing provider configuration using mocks or a fake-data delivery sandbox. Verify independent channel feedback and admin failure flags.
- [ ] Check admin sessions/history/recording headers and CSVs: real start/stimulation/end times, unknown historical times shown as unknown, no midnight assignedFor displayed as a session time.

## Validation

Passed: 66 fake-data security/correctness tests, ESLint, Prisma client generation, and the Next.js production build including TypeScript checks. No PostgreSQL-backed concurrency test or live provider delivery was run; the manual checklist remains required before deployment.

## Changed files

Complete source diff: [phase-2.patch](./phase-2.patch).

- Modify [package.json](<../package.json>).
- Add [prisma/migrations/20261202130000_phase2_correctness/migration.sql](<../prisma/migrations/20261202130000_phase2_correctness/migration.sql>).
- Modify [prisma/schema.prisma](<../prisma/schema.prisma>).
- Modify [prisma/seed.js](<../prisma/seed.js>).
- Modify [src/app/admin/(protected)/activity/chatlogs/[id]/page.tsx](<../src/app/admin/(protected)/activity/chatlogs/[id]/page.tsx>).
- Modify [src/app/admin/(protected)/activity/page.tsx](<../src/app/admin/(protected)/activity/page.tsx>).
- Modify [src/app/admin/(protected)/activity/recordings/[id]/page.tsx](<../src/app/admin/(protected)/activity/recordings/[id]/page.tsx>).
- Modify [src/app/admin/(protected)/codes/page.tsx](<../src/app/admin/(protected)/codes/page.tsx>).
- Modify [src/app/admin/(protected)/page.tsx](<../src/app/admin/(protected)/page.tsx>).
- Modify [src/app/admin/(protected)/users/[id]/page.tsx](<../src/app/admin/(protected)/users/[id]/page.tsx>).
- Modify [src/app/api/admin/activity/route.ts](<../src/app/api/admin/activity/route.ts>).
- Modify [src/app/api/admin/surveys/route.ts](<../src/app/api/admin/surveys/route.ts>).
- Modify [src/app/api/chat/rag/route.ts](<../src/app/api/chat/rag/route.ts>).
- Modify [src/app/api/patient/code/route.ts](<../src/app/api/patient/code/route.ts>).
- Add [src/app/api/patient/consent/route.ts](<../src/app/api/patient/consent/route.ts>).
- Modify [src/app/api/patient/contact/route.ts](<../src/app/api/patient/contact/route.ts>).
- Modify [src/app/api/patient/login/route.ts](<../src/app/api/patient/login/route.ts>).
- Modify [src/app/api/patient/recordings/route.ts](<../src/app/api/patient/recordings/route.ts>).
- Modify [src/app/api/patient/recordings/upload/route.ts](<../src/app/api/patient/recordings/upload/route.ts>).
- Add [src/app/api/patient/session/route.ts](<../src/app/api/patient/session/route.ts>).
- Modify [src/app/api/patient/survey/route.ts](<../src/app/api/patient/survey/route.ts>).
- Add [src/app/consent/layout.tsx](<../src/app/consent/layout.tsx>).
- Modify [src/app/consent/page.tsx](<../src/app/consent/page.tsx>).
- Add [src/app/instructions/layout.tsx](<../src/app/instructions/layout.tsx>).
- Modify [src/app/instructions/page.tsx](<../src/app/instructions/page.tsx>).
- Modify [src/app/login/page.tsx](<../src/app/login/page.tsx>).
- Add [src/app/resources/layout.tsx](<../src/app/resources/layout.tsx>).
- Add [src/app/survey/layout.tsx](<../src/app/survey/layout.tsx>).
- Modify [src/app/survey/page.tsx](<../src/app/survey/page.tsx>).
- Add [src/app/video-recording-start/layout.tsx](<../src/app/video-recording-start/layout.tsx>).
- Modify [src/app/video-recording-start/page.tsx](<../src/app/video-recording-start/page.tsx>).
- Add [src/components/ContactFailures.tsx](<../src/components/ContactFailures.tsx>).
- Modify [src/components/RecordingWidget.tsx](<../src/components/RecordingWidget.tsx>).
- Modify [src/hooks/useRequirePatientSession.ts](<../src/hooks/useRequirePatientSession.ts>).
- Add [src/lib/complete-session.ts](<../src/lib/complete-session.ts>).
- Add [src/lib/consent.ts](<../src/lib/consent.ts>).
- Add [src/lib/contact-delivery.ts](<../src/lib/contact-delivery.ts>).
- Add [src/lib/patient-access.ts](<../src/lib/patient-access.ts>).
- Modify [src/lib/patientCode.ts](<../src/lib/patientCode.ts>).
- Modify [src/lib/session.ts](<../src/lib/session.ts>).
- Add [src/lib/survey-validation.ts](<../src/lib/survey-validation.ts>).
- Modify [tests/phase1-security.test.cjs](<../tests/phase1-security.test.cjs>).
- Add [tests/phase2-correctness.test.cjs](<../tests/phase2-correctness.test.cjs>).
