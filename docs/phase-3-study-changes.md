# Phase 3 — Study changes

Branch: `phase-3-study-changes`, based on the Phase 2 checkpoint. Phase 2 remains independently reviewable on `phase-2-correctness`. Nothing has been pushed, deployed, or sent to live email/SMS services. Automated fixtures are fake.

## Scope and files

New Before-Treatment Survey page/layout/API, shared survey radio controls, after-treatment form and validation, Prisma survey/alert models and migration, session prerequisites, server alert rules/delivery, admin alert inbox/settings/workflow/retry APIs and UI, patient history/admin tables/CSV data, focused tests and scoped survey CSS. Exact files and a complete diff appear below.

## Study behavior

- The flow is Consent → Camera → Before-Treatment Survey → Instructions → After-Treatment Survey → Done. Server checks enforce consent, video choice, KSS and session prerequisites. A submitted KSS answer is never prefilled; revisiting that page redirects to instructions.
- The Before-Treatment Survey uses the user-supplied Karolinska Sleepiness Scale (Åkerstedt & Gillberg, 1990) instruction and nine anchors exactly. Nine full-width stacked radio cards start unselected. Continue is disabled with an explanation until an answer is chosen. Failed saves retain the selected answer for retry.
- PreTreatmentSurvey has a unique assignment ID, patient ID, server-created timestamp and a database CHECK constraint for scores 1–9. The API rejects fractional/missing/out-of-range answers and late submissions after stimulation. An identical retry is idempotent; a different answer after submission is rejected. KSS never generates an alert, email or clinical message.
- The after-treatment survey preserves the existing validated question/instruction wording and adds only the requested “Burning sensation” 0–10 item. Pain remains the existing 0–100 scale. All six required answers start empty/unselected; pain has no placeholder. Missing items have visible text and borders, and submission remains disabled until the form is complete.
- Each optional effect requires both a description and a whole-number score. Explicit zero is preserved. Empty pairs are stored as null; partial pairs are rejected and can be cleared in the UI. Required answers are never defaulted to zero on the server.
- KSS and burning appear in session tables, patient history and CSV exports. Burning is nullable in storage **only for legacy surveys**; new submissions require it. Historical KSS/burning answers are not fabricated.

## Alerts and permissions

- The alert whitelist contains itching, headache, fatigue, dizziness, burning and each completed optional side effect. At the default threshold, 6 does not alert and 7 does. Pain and KSS are excluded regardless of score.
- AlertSettings defaults to threshold 7 and the two explicitly requested recipients, clee33@arizona.edu and mokshatalapaneni@arizona.edu. ADMIN can configure a whole-number threshold 1–10 and 1–10 recipient addresses. Use fake/sandbox recipients when running preview tests; no message was sent during implementation.
- The survey transaction stores a durable snapshot of qualifying items, threshold, recipients, patient identifier and StudySettings.timezone. Alert rows and provider calls run **after** the successful survey response. Scheduler, alert-row creation or email failure cannot undo the saved survey; pending work remains visible and retryable from the admin inbox. Database errors preventing the survey transaction itself from committing still report submission failure normally.
- One AdverseEventAlert is created per qualifying item, protected by `(surveyResponseId, item)` uniqueness. Pending processing is cleared only when alert rows persist. Concurrent workers use delivery claims; stale claims can be retried after ten minutes.
- The email body contains four fields only: patient ID, canonical item, score and study-local time. No name, DOB, optional free-text description, KSS or pain score is included. Optional items are named “Other effect 1/2/3” in emails to avoid copying participant-entered text.
- Email uses a stable Resend HTTP idempotency key and a ten-second request timeout. The installed Resend SDK lacks HTTP idempotency options, so this path calls the documented HTTPS API directly without upgrading dependencies. [Resend retains idempotency keys for 24 hours](https://resend.com/changelog/idempotency-keys); retries beyond that window can duplicate an email if a previous provider acceptance was never recorded. Do not interpret the system as exactly-once external delivery.
- Delivery states are PENDING → SENDING → SENT or FAILED. SENT means provider acceptance, not proof of mailbox delivery. Successful accepted delivery records ALERT_SENT once with its alert ID. Failures contain generic errors, not provider secrets or response bodies.
- Admin home shows the inbox, pending alert-processing count, delivery failures and workflow history, with pagination/filtering. ADMIN may retry pending/failed work. Both roles may acknowledge NEW alerts, then resolve ACKNOWLEDGED alerts, with server-owned actor IDs/times and notes. Skipped/reversed/stale transitions fail. Only ADMIN can change alert settings; direct API permission checks enforce this independently of hidden controls.
- Alert creation/delivery is attempted immediately with Next.js `after()`. Persisted failures require ADMIN retry from the inbox; no unattended cron schedule is configured in this phase.

## Migration

Apply [Phase 3 migration](../prisma/migrations/20261202140000_phase3_study_changes/migration.sql) after Phase 1 and Phase 2. It adds PreTreatmentSurvey and its range/uniqueness constraints; nullable historical burning scores with a range check; durable alert payload/pending fields on SurveyResponse; AlertSettings with the requested defaults; and AdverseEventAlert with delivery/workflow indexes and uniqueness.

No existing answer is changed or backfilled, and no historical alert emails are queued. Review any active sessions before upgrading: a session that already began stimulation without KSS cannot submit a retrospectively invented before-treatment answer. Coordinate an appropriate study-team disposition rather than inserting answers to bypass the guard.

## Manual checklist — fake data only

- [ ] Apply migrations to disposable PostgreSQL. Verify old surveys retain null burning, new KSS has no default, and the unique/range constraints reject duplicate or invalid direct inserts.
- [ ] Complete the fake patient flow in order. Direct navigation/API calls cannot bypass consent/video choice/KSS/session prerequisites.
- [ ] Compare all KSS wording and anchors against the supplied request. Confirm nine stacked full-width cards, nothing selected, clear disabled-Continue explanation, keyboard radio navigation and visible focus.
- [ ] Save KSS 1 and 9; reject 0, 10, fractions, missing values and malformed values. Repeated same-answer requests create one row. A changed answer after submission fails. Failed saves show retry. KSS 9 alone produces no alert/email or clinical message.
- [ ] Confirm the after-treatment pain question and side-effect instruction are unchanged. All six required answers are empty initially; pain has no placeholder. Omit each required field in both browser and direct API tests: submission must fail.
- [ ] Test each optional effect with description only, score only, neither, and both (including zero). Only complete pairs save. Clear buttons reset both fields.
- [ ] Submit fake side-effect scores 6, 7 and 10 for every named and optional item. At threshold 7, only 7 and 10 alert. Pain 100/KSS 9 alone do not alert. Check multiple qualifying items create separate records, with no duplicates on retries.
- [ ] Inspect mocked/sandbox email contents: patient ID, canonical item, score and Phoenix time only. No names/DOBs/free text. Change default recipients to sandbox addresses before any delivery test.
- [ ] Simulate scheduler failure, alert insert failure, provider error, timeout, and provider success followed by DB update failure. Survey still completes and clears its cookie; unresolved work remains visible. Retry from ADMIN inbox and verify persisted states/activity events.
- [ ] Send concurrent delivery retries and verify only one worker claims an alert. Replayed survey processing creates no duplicate alerts. Test stale SENDING recovery with fake timestamps.
- [ ] As SUB_ADMIN, view/acknowledge/resolve alerts. Reject direct settings changes and delivery retry requests with 403. As ADMIN, update settings and confirm they apply to new submissions; queued alerts keep their snapshot.
- [ ] Verify workflow NEW → ACKNOWLEDGED → RESOLVED, server-owned who/when, notes preserved at each stage, and rejected skip/reverse/race transitions. Audit logs show views, exports, edits and workflow actions.
- [ ] Review admin session tables, standalone survey table, patient history and CSVs: KSS/burning values including intentional zero, blank historical values, and study-timezone timestamps.
- [ ] Verify server redirect behavior after completion, recording failure updates, and unsupported camera browsers after the final integration changes.

## Validation

Passed: 83 fake-data security/correctness/study tests, full source/script/test ESLint, Prisma client generation and schema validation, and the Next.js production build including TypeScript. The existing non-blocking baseline-browser-mapping freshness warning remains. No live provider delivery, PostgreSQL migration/concurrency execution, or authenticated browser camera flow was performed. Those checks remain in the checklist above; broad integration/E2E work is Phase 5.

A separate package-lock.json edit normalizing the project name from uofa_hbn to scna was found during final review. It is preserved in the worktree and excluded from the Phase 3 patch/commit; no dependency version changes were made for this phase.

## Changed files

Complete source diff: [phase-3.patch](./phase-3.patch).

- Modify [package.json](<../package.json>).
- Add [prisma/migrations/20261202140000_phase3_study_changes/migration.sql](<../prisma/migrations/20261202140000_phase3_study_changes/migration.sql>).
- Modify [prisma/schema.prisma](<../prisma/schema.prisma>).
- Modify [src/app/admin/(protected)/activity/page.tsx](<../src/app/admin/(protected)/activity/page.tsx>).
- Add [src/app/admin/(protected)/alert-settings/layout.tsx](<../src/app/admin/(protected)/alert-settings/layout.tsx>).
- Add [src/app/admin/(protected)/alert-settings/page.tsx](<../src/app/admin/(protected)/alert-settings/page.tsx>).
- Modify [src/app/admin/(protected)/page.tsx](<../src/app/admin/(protected)/page.tsx>).
- Modify [src/app/admin/(protected)/surveys/page.tsx](<../src/app/admin/(protected)/surveys/page.tsx>).
- Modify [src/app/admin/(protected)/users/[id]/page.tsx](<../src/app/admin/(protected)/users/[id]/page.tsx>).
- Modify [src/app/api/admin/activity/route.ts](<../src/app/api/admin/activity/route.ts>).
- Add [src/app/api/admin/alert-settings/route.ts](<../src/app/api/admin/alert-settings/route.ts>).
- Add [src/app/api/admin/alerts/[id]/route.ts](<../src/app/api/admin/alerts/[id]/route.ts>).
- Add [src/app/api/admin/alerts/process/route.ts](<../src/app/api/admin/alerts/process/route.ts>).
- Add [src/app/api/admin/alerts/route.ts](<../src/app/api/admin/alerts/route.ts>).
- Modify [src/app/api/admin/surveys/route.ts](<../src/app/api/admin/surveys/route.ts>).
- Add [src/app/api/patient/pre-treatment-survey/route.ts](<../src/app/api/patient/pre-treatment-survey/route.ts>).
- Modify [src/app/api/patient/recordings/route.ts](<../src/app/api/patient/recordings/route.ts>).
- Modify [src/app/api/patient/session/route.ts](<../src/app/api/patient/session/route.ts>).
- Modify [src/app/api/patient/survey/route.ts](<../src/app/api/patient/survey/route.ts>).
- Add [src/app/before-treatment-survey/layout.tsx](<../src/app/before-treatment-survey/layout.tsx>).
- Add [src/app/before-treatment-survey/page.tsx](<../src/app/before-treatment-survey/page.tsx>).
- Modify [src/app/globals.css](<../src/app/globals.css>).
- Modify [src/app/survey/page.tsx](<../src/app/survey/page.tsx>).
- Modify [src/app/video-recording-start/page.tsx](<../src/app/video-recording-start/page.tsx>).
- Add [src/components/AlertInbox.tsx](<../src/components/AlertInbox.tsx>).
- Add [src/components/SurveyChoices.tsx](<../src/components/SurveyChoices.tsx>).
- Add [src/lib/alert-delivery.ts](<../src/lib/alert-delivery.ts>).
- Add [src/lib/alert-rules.ts](<../src/lib/alert-rules.ts>).
- Modify [src/lib/complete-session.ts](<../src/lib/complete-session.ts>).
- Modify [src/lib/patient-access.ts](<../src/lib/patient-access.ts>).
- Modify [src/lib/survey-validation.ts](<../src/lib/survey-validation.ts>).
- Modify [tests/phase2-correctness.test.cjs](<../tests/phase2-correctness.test.cjs>).
- Add [tests/phase3-study.test.cjs](<../tests/phase3-study.test.cjs>).
