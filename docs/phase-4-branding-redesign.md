# Phase 4 branding and redesign

Branch: `phase-4-branding-redesign`. The patient flow and study-team workspace now share a consistent SCNA design system, with functional progress/resume, contact access, search, upload feedback and adherence reporting. Consent and validated survey wording were preserved as found in the repository. No study frequency was assumed.

## Interface changes

- Sticky white header with the 3px UA-red stripe, SCNA identity and navy title. Patient pages have the six-step progress bar, high-contrast toggle and persistent Contact Study Team dialog. Study contact phone/email are fetched from the server and appear in the dialog/footer, including login and exit. The public contact endpoint returns only study contact information.
- Poppins throughout, patient body text/controls at least 18px, pill actions, 16–24px main cards, soft shadows, 3px focus outlines and reduced-motion support. Dark foreground variants keep text readable on status backgrounds and on the lighter teal hover color. Status labels retain text/icons rather than color alone.
- Camera screen uses explicit Yes/No cards and a preview status. Mobile places consent choices before the preview; choosing No hides the unused preview. Re-clicking the selected choice does not leave camera startup stuck. Camera streams stop on change/unmount.
- Admin header/sidebar provide current-route navigation, role badge, account identity and logout. ADMIN-only sections remain hidden from SUB_ADMIN, with existing server permissions intact. Global Patient ID search is case-insensitive, debounced, bounded to eight minimal ID/status results and authorized on every request.
- Dashboard has a navy-to-teal header, active participant/session/open alert/low code/inactive cards, actual recent session times, an initially server-rendered alert inbox, code follow-up and contact delivery failures. A new participant is not counted as inactive until the configured interval has elapsed since creation/sign-in.
- Shared styles cover existing account, code, survey, recording, chat, knowledge, contact and audit screens while keeping their routes. History uses a session timeline and adds contact messages and adherence summaries.

## Progress, uploads and adherence

- Instruction index and completion time are stored on CodeAssignment. Navigation is validated and saved under the existing per-patient transaction lock. Earlier steps may be revisited; normal forward progress is one step at a time, retaining the existing Step 10 shortcut. Completing instructions requires the last step. Submission requires saved instruction completion.
- Resume uses server milestones: consent → camera choice → KSS → instructions → after-treatment survey. Refresh restores the instruction index. It does not prefill any editable survey answer. Partial, unsaved survey answers are not persisted by this phase.
- Upload preparation uses a client-generated UUID solely as an idempotency identifier. The server owns the recording ID/path, checks the authenticated patient/session, and reuses the existing pending row on retry. A conflicting UUID belonging to another session never exposes its record.
- Upload progress and three application-level attempts are shown. Retries reuse the same record/path and keep overwrite disabled. Only the signed callback confirms UPLOADED. After failed confirmation, the browser retains the pending record and video in memory for manual retry; explicit continuation reports the recording failure. No failed confirmation is presented as a successful save.
- Browser unload/link warnings cover unsaved recordings. A forced browser close can still lose in-memory bytes. Resuming instructions after refresh starts a new recording segment when consent allows; it cannot reconstruct an interrupted recording.
- Adherence is based on explicit planned dates entered by ADMIN on patient history. SUB_ADMIN can view adherence but cannot change dates. Counts include completed sessions, expected dates through the study-local current day, past planned days without completion, upcoming dates and average length where real start/end timestamps exist. Today is not labeled missed until it has passed. With no plan, expected/missed counts show “—”.

## Prisma migration

[20261204120000_phase4_experience/migration.sql](../prisma/migrations/20261204120000_phase4_experience/migration.sql) adds:

- CodeAssignment.instructionStep (0–10 CHECK, default 0) and nullable instructionsCompletedAt.
- VideoRecording.uploadRequestId with a unique index. Historical rows keep null.
- PlannedSession with a unique patient/date pair. No expected dates are seeded or inferred.

Apply to a disposable fake-data database first. The migration has **not** been run against a database here. Apply before serving the new code. Earlier versions did not store instruction indexes; deploy between participant sessions to avoid restarting an old active session at an unknown step. Historical times/answers remain untouched.

## Validation

Passed: 118 fake-data tests, TypeScript checking, ESLint, Prisma client generation/schema validation, and the production build. The existing baseline-browser-mapping freshness warning remains. Fake-data components were rendered in a local visual-only preview and reviewed in the browser for camera/admin layout, including a 390px mobile frame. That preview does not claim live authentication, camera permission, provider delivery or upload end-to-end coverage. Core foreground/background pairs are checked for 4.5:1 contrast; this is not a blanket automated WCAG certification of every browser state.

No real participant data, database migration, live email/SMS/Blob upload, push or deployment was used. Native Git/Node are unavailable in this environment; temporary tools were used for local branch/checks. The consent wording/version edits already present in the repo were not replaced or characterized as IRB-approved.

## Manual checklist — fake data only

- [ ] Apply the migration to disposable PostgreSQL, then generate the client. Confirm old answers/timestamps remain unchanged, planned dates are empty, and upload request IDs are unique.
- [ ] Walk the patient flow on desktop/mobile: sticky header, all six progress stages, large text, visible focus, no horizontal page overflow, persistent contact access and correct footer. Check login, consent, camera, before/after surveys, instructions, resources and exit.
- [ ] Toggle high contrast, refresh, and verify persistence; test with browser storage disabled. Check reduced motion, 200% zoom and keyboard-only navigation, including dialogs and the mobile admin menu.
- [ ] Verify consent and survey wording against the prior version. All survey answers remain empty initially; refresh must not introduce default scores.
- [ ] Refresh at instruction steps 2, 9, 10 and 11. Resume at the stored index. Reject out-of-range/skipped forward indexes and FINISH before the last step via direct API calls. Verify completed/expired sessions still fail server checks.
- [ ] Confirm choosing No never starts a camera. Test Yes, repeated Yes, camera permission denial, camera startup failure, No after Yes, and navigation while a permission request is pending.
- [ ] Upload a fake WebM: progress, retry number and signed confirmation appear. Interrupt the network; verify automatic attempts and explicit retry use one recording row/path. Delay the callback, then retry; no duplicate upload or overwrite is authorized.
- [ ] Try another patient's retry UUID/path: reject without revealing its record. Complete or explicitly abandon upload before advancing to the survey. Verify failure activity and no false success message.
- [ ] Attempt link navigation/refresh mid-recording or mid-upload: browser warning appears where supported. Document the forced-close limitation; video bytes are not stored for recovery after closing the page.
- [ ] Submit a survey after FINISH; cookie clears and /exit displays Done. Try reopening completed consent/camera/KSS routes with an active session: the server resumes at the correct next step.
- [ ] Verify offline banner after ten seconds of unreachable session checks and on browser offline events. Reconnect; status clears after successful verification, contact information retries and server checks remain authoritative.
- [ ] As ADMIN and SUB_ADMIN, search an exact/partial/lowercase fake Patient ID. Check bounded results, empty results, network error, keyboard access, current sidebar item and logout. Anonymous/deleted/demoted accounts cannot use the search API.
- [ ] Confirm all dashboard counts near Phoenix midnight, including recently created patients, zero codes, open alerts and sessions crossing midnight. Show unknown timestamps as unknown, not assignment midnight.
- [ ] Inspect patient history: timestamps, KSS, survey scores, recording links, chats, alerts and contact messages. All dates/times use study-local MM/DD/YYYY and 12-hour AM/PM formatting.
- [ ] With no planned dates, expected/missed counts are unknown. Add past/today/future fake planned dates as ADMIN; check completion matching, missed past days, upcoming count and average duration. Reject SUB_ADMIN plan changes and verify audit entries.
- [ ] Test the complete recording/upload/session flow in Chrome and Safari using fake data. The visual preview and mocked tests do not establish cross-browser camera/upload success.

## Changed files

[Complete source diff against branch HEAD](./phase-4.patch). Existing unrelated worktree files are not included.

- Modify [README.md](<../README.md>).
- Modify [prisma/schema.prisma](<../prisma/schema.prisma>).
- Add [prisma/migrations/20261204120000_phase4_experience/migration.sql](<../prisma/migrations/20261204120000_phase4_experience/migration.sql>).
- Modify [src/app/layout.tsx](<../src/app/layout.tsx>).
- Modify [src/app/globals.css](<../src/app/globals.css>).
- Modify [src/app/consent/page.tsx](<../src/app/consent/page.tsx>).
- Modify [src/app/instructions/page.tsx](<../src/app/instructions/page.tsx>).
- Modify [src/app/video-recording-start/page.tsx](<../src/app/video-recording-start/page.tsx>).
- Modify [src/app/admin/(protected)/layout.tsx](<../src/app/admin/(protected)/layout.tsx>).
- Modify [src/app/admin/(protected)/page.tsx](<../src/app/admin/(protected)/page.tsx>).
- Modify [src/app/admin/(protected)/dashboard/page.tsx](<../src/app/admin/(protected)/dashboard/page.tsx>).
- Modify [src/app/admin/(protected)/users/[id]/page.tsx](<../src/app/admin/(protected)/users/[id]/page.tsx>).
- Modify [src/app/admin/(protected)/codes/[id]/ClientPage.tsx](<../src/app/admin/(protected)/codes/[id]/ClientPage.tsx>).
- Modify [src/app/api/patient/session/route.ts](<../src/app/api/patient/session/route.ts>).
- Modify [src/app/api/patient/recordings/route.ts](<../src/app/api/patient/recordings/route.ts>).
- Add [src/app/api/study/contact/route.ts](<../src/app/api/study/contact/route.ts>).
- Add [src/app/api/admin/search/route.ts](<../src/app/api/admin/search/route.ts>).
- Add [src/app/api/admin/patients/[id]/schedule/route.ts](<../src/app/api/admin/patients/[id]/schedule/route.ts>).
- Add [src/components/AppFrame.tsx](<../src/components/AppFrame.tsx>).
- Add [src/components/StudyContact.tsx](<../src/components/StudyContact.tsx>).
- Add [src/components/AdminSearch.tsx](<../src/components/AdminSearch.tsx>).
- Modify [src/components/AdminLogoutBar.tsx](<../src/components/AdminLogoutBar.tsx>).
- Modify [src/components/AlertInbox.tsx](<../src/components/AlertInbox.tsx>).
- Modify [src/components/DateOfBirthSelect.tsx](<../src/components/DateOfBirthSelect.tsx>).
- Add [src/components/PlannedDates.tsx](<../src/components/PlannedDates.tsx>).
- Modify [src/components/RecordingWidget.tsx](<../src/components/RecordingWidget.tsx>).
- Modify [src/components/SessionConnectionStatus.tsx](<../src/components/SessionConnectionStatus.tsx>).
- Add [src/lib/adherence.ts](<../src/lib/adherence.ts>).
- Add [src/lib/patient-progress.ts](<../src/lib/patient-progress.ts>).
- Modify [src/lib/patient-access.ts](<../src/lib/patient-access.ts>).
- Modify [src/lib/complete-session.ts](<../src/lib/complete-session.ts>).
- Modify [src/lib/study-time.ts](<../src/lib/study-time.ts>).
- Add [tests/phase4-experience.test.cjs](<../tests/phase4-experience.test.cjs>).
- Add [tests/phase4-preview.tsx](<../tests/phase4-preview.tsx>).
- Modify [tests/phase2-correctness.test.cjs](<../tests/phase2-correctness.test.cjs>).
- Modify [tests/flow-admin-reliability.test.cjs](<../tests/flow-admin-reliability.test.cjs>).
