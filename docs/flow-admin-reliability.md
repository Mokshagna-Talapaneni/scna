# SCNA patient flow and admin reliability

Branch: `scna-flow-admin-reliability`. This change restores Patient ID + DOB + PIN login, improves recording playback/callbacks, schedules alert retries, and updates patient/admin workflows and branding. The exact file list and complete diff are below. No secrets or real participant data were used, and nothing was deployed or pushed.

## Login and dates

- Patient login requires a real YYYY-MM-DD calendar date, year 1900 or later, not after today's date in StudySettings.timezone. Unknown ID, inactive account, wrong DOB and wrong PIN have the same 401 body. Invalid input returns the requested 400 message. Valid credentials followed by no available code or an already completed session return the two distinct 409 messages. Unexpected exceptions are logged by message and return the requested 500 message.
- Patient ID lookup remains case-insensitive and unknown IDs still use a dummy bcrypt comparison. DOB is compared using calendarDate, without interpreting birth dates as local-time instants. Every credential failure contributes to the existing rolling LoginAttempt budget.
- On Vercel, the platform-controlled x-vercel-forwarded-for supplies the patient IP key. The non-Vercel patient fallback uses the first x-forwarded-for address; deploy behind a trusted proxy that replaces forwarded headers.
- Patient login, Create Patient and Edit Patient use large Month, Day, Year selects. Empty DOB controls start unselected and cannot select year 0001. Server validation rejects impossible dates even if the client is bypassed. Existing DOB values populate only administrative editing forms; survey answers are not prefilled.
- Dates displayed in the UI, CSV/TXT exports and alert emails use MM/DD/YYYY; timestamps use 12-hour hours/minutes and AM/PM in StudySettings.timezone. Calendar-only DOB values preserve their day. ISO/ YYYY-MM-DD remains the internal API/database representation. Filter controls also use Month/Day/Year order.
- Admin login now uses separate LoginAttempt keys and counts only failed credentials, 10 per email and per IP over 15 minutes. Successes do not consume the failure budget. There is no account lock/unlock state.

## Patient and staff workflows

- Successful patient creation shows the exact new ID, Copy and an inline “Add stimulation codes now” textarea. ACTIVE patients with zero AVAILABLE codes get an icon/text warning in the patient list and dashboards.
- Both roles may edit first name, last name and DOB. The server whitelists only those fields; ID/PIN/status changes cannot be smuggled into profile editing. Separate status/PIN actions remain available and audited. No patient deletion permission was added.
- `/admin/users/[id]` is the paginated session history, linked from patient list and code management. It includes real start/stimulation/completion times, KSS, survey scores, recordings, chats and alerts with workflow details.
- ChatWidget and ResourceDock are hidden on login, exit and admin routes. Chat 401s show the requested sign-in message.
- Contact feedback is in-page: both channels sent, one channel sent with the configured study phone, or a visible error and Retry. If no contact phone is configured, the app does not invent a phone number.
- Session verification displays the requested offline message after ten seconds without a response, and retries on reconnect, visibility/pageshow and a periodic check. The server remains authoritative; the offline banner does not grant access.
- Production consent pages render only the configuration warning while IRB placeholders remain. Consent writes and subsequent patient actions are blocked server-side; contact remains available. Both study and video placeholders are retained unchanged. No study text was invented.
- The validated knee-pain question is unchanged; its JSX has the requested PI-confirmation TODO.
- Title, headers and footer now identify Sleep & Circadian Neuromodulation Assistant and Pain Neuroscience Research Lab · College of Nursing · The University of Arizona.

## Recording and alert reliability

- Private Blob get receives the Range header. The installed SDK reports statusCode 200 even when the underlying request is partial, so the route uses Content-Range to return HTTP 206. It forwards Content-Length when available, sends Accept-Ranges: bytes and retains private/no-store/nosniff. Byte-range forwarding and 206 headers are tested with fake streams. **Actual Chrome and Safari playback/seeking remain manual checks**, not a claimed browser pass.
- Upload callback validation uses ClientError/400; database and unexpected failures return 500 for retry. Error logs contain classification only, not request bodies or tokens. Invalid/missing signatures remain rejected.
- `vercel.json` schedules GET `/api/cron/alerts` every ten minutes. It checks a constant-time digest of `Authorization: Bearer <CRON_SECRET>` and awaits the same bounded pending-survey/delivery batch used by the ADMIN retry endpoint. Existing claim/idempotency protections remain in place. Delivery failures remain persisted for subsequent runs.
- Vercel sends the secret using its [documented Authorization header](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs). The ten-minute schedule requires a plan supporting sub-daily runs; [Hobby is limited to daily cron jobs](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing). No hosted cron or live delivery was exercised here.

## Authorization and audit

- POST logout always clears the cookie. Middleware explicitly permits logout to reach the handler with missing/expired sessions; unsupported methods remain unsupported.
- Layouts authorize without creating view records. Data pages call requireAdminPage once, and client pages now have small server wrappers that do the same. ContactFailures no longer writes another page-view event. One server page render creates one view entry; separate requests such as prefetches/refreshes can create their own entries.
- Ordinary API GETs authorize but do not audit. Exports, downloads, streams and mutations retain requested/result audit events. Redundant local ensureAdmin helpers were removed from wrapped routes. No route's server permission enforcement was removed except the explicitly requested logout exception.

## Prisma migration

**No new migration is required.** This change reuses the existing LoginAttempt, patient/session, recording and alert models. Earlier migrations must already be applied. The old LoginRateLimit table is not used by the new admin limiter and is left intact to avoid an unrelated destructive migration.

## Validation

Passed: 107 fake-data tests, TypeScript checking, ESLint and the production build. Automated checks use mocked database/provider boundaries. The existing non-blocking baseline-browser-mapping freshness warning remains. Live PostgreSQL concurrency, Blob callbacks, cron deployment and authenticated Chrome/Safari seeking are not covered by mocked tests. No migration or provider notification was run.

## Manual test checklist

- [ ] Log in with correct ID+DOB+PIN, lowercase/padded ID and leading-zero PIN. Verify the cookie, lastLoginAt and expected activity events.
- [ ] Wrong DOB/PIN, unknown ID and inactive accounts give identical 401 bodies; malformed dates, Feb 30, 1900-02-29, year 0001 and future dates return 400.
- [ ] With verified credentials, zero available codes returns the specified 409; completed today returns the other 409. Simulate a database failure and verify 500, not a credential error. Verify the page displays each message.
- [ ] Confirm the 11th ID failure and 31st patient IP failure return 429; verify Vercel ignores a spoofed x-forwarded-for. Admin successes do not consume quota; the 11th admin email/IP failure is denied. Test concurrent requests against disposable PostgreSQL.
- [ ] Check blank Month/Day/Year selects and numeric PIN keyboard/autocomplete settings. Create/edit DOB as both staff roles; impossible dates are rejected server-side.
- [ ] Create a fake patient: Copy its ID, add codes inline and verify the zero-code warning clears. Confirm warnings only for ACTIVE patients with zero AVAILABLE codes.
- [ ] In **Chrome**, play a fake private recording, seek forward/backward before the entire recording downloads, and inspect Range, 206, Content-Range, Content-Length and Accept-Ranges. Repeat in **Safari** with a compatible fake WebM recording. Confirm no-store/nosniff and auth rejection. Record browser versions and results before release.
- [ ] Send a signed fake callback with invalid identity/path: 400. Simulate callback DB failure: 500 and a successful later retry. Ensure logs have no tokens/bodies.
- [ ] Verify widgets are absent on /login, /exit, /admin and /admin/*; an expired chat session shows the requested message.
- [ ] Exercise both/one/neither contact-channel success using mocked providers. Confirm the configured phone appears for partial success; both failures keep the message and offer Retry.
- [ ] Block network access to the session endpoint for more than ten seconds: offline message appears. Reconnect: verification retries and the message clears. Confirm no protected action is permitted offline.
- [ ] Set VERCEL_ENV=production with placeholders present: consent page and direct consent/continuation APIs are blocked with the configuration message. No clinical text was replaced.
- [ ] Call cron with missing, incorrect and correct fake secret. Only authorized requests process the queue. Verify deployed schedule support and a real scheduled invocation in a fake-data environment.
- [ ] Logout with valid, expired and absent admin cookies: cookie always expires. GET logout is not permitted.
- [ ] Load each admin page: one view event per server request, no additional ContactFailures/layout event. Ordinary API reads produce no audit entry; exports/downloads/streams/mutations do.
- [ ] As SUB_ADMIN, edit name/DOB and confirm audit entries; attempts to modify other fields fail. Check History links and all timeline sections on multiple fake sessions.
- [ ] Check MM/DD/YYYY and 12-hour AM/PM across pages, timeline, CSV/TXT and email at Phoenix midnight boundaries. Verify DOB does not shift one day.
- [ ] Verify branding and README environment/provisioning guidance. Confirm knee-pain survey wording is unchanged.

## Changed files

[Complete diff](./flow-admin-reliability.patch)

- Modify [Neuromodulation_Technical_Handover.md](<../Neuromodulation_Technical_Handover.md>).
- Modify [README.md](<../README.md>).
- Modify [middleware.ts](<../middleware.ts>).
- Add [src/app/admin/(protected)/activity/ClientPage.tsx](<../src/app/admin/(protected)/activity/ClientPage.tsx>).
- Modify [src/app/admin/(protected)/activity/page.tsx](<../src/app/admin/(protected)/activity/page.tsx>).
- Add [src/app/admin/(protected)/admins/ClientPage.tsx](<../src/app/admin/(protected)/admins/ClientPage.tsx>).
- Modify [src/app/admin/(protected)/admins/layout.tsx](<../src/app/admin/(protected)/admins/layout.tsx>).
- Modify [src/app/admin/(protected)/admins/page.tsx](<../src/app/admin/(protected)/admins/page.tsx>).
- Add [src/app/admin/(protected)/alert-settings/ClientPage.tsx](<../src/app/admin/(protected)/alert-settings/ClientPage.tsx>).
- Modify [src/app/admin/(protected)/alert-settings/layout.tsx](<../src/app/admin/(protected)/alert-settings/layout.tsx>).
- Modify [src/app/admin/(protected)/alert-settings/page.tsx](<../src/app/admin/(protected)/alert-settings/page.tsx>).
- Modify [src/app/admin/(protected)/audit/page.tsx](<../src/app/admin/(protected)/audit/page.tsx>).
- Add [src/app/admin/(protected)/chatlogs/ClientPage.tsx](<../src/app/admin/(protected)/chatlogs/ClientPage.tsx>).
- Modify [src/app/admin/(protected)/chatlogs/page.tsx](<../src/app/admin/(protected)/chatlogs/page.tsx>).
- Add [src/app/admin/(protected)/codes/ClientPage.tsx](<../src/app/admin/(protected)/codes/ClientPage.tsx>).
- Add [src/app/admin/(protected)/codes/[id]/ClientPage.tsx](<../src/app/admin/(protected)/codes/[id]/ClientPage.tsx>).
- Modify [src/app/admin/(protected)/codes/[id]/page.tsx](<../src/app/admin/(protected)/codes/[id]/page.tsx>).
- Modify [src/app/admin/(protected)/codes/page.tsx](<../src/app/admin/(protected)/codes/page.tsx>).
- Add [src/app/admin/(protected)/contact/ClientPage.tsx](<../src/app/admin/(protected)/contact/ClientPage.tsx>).
- Modify [src/app/admin/(protected)/contact/layout.tsx](<../src/app/admin/(protected)/contact/layout.tsx>).
- Modify [src/app/admin/(protected)/contact/page.tsx](<../src/app/admin/(protected)/contact/page.tsx>).
- Modify [src/app/admin/(protected)/dashboard/page.tsx](<../src/app/admin/(protected)/dashboard/page.tsx>).
- Add [src/app/admin/(protected)/knowledge/ClientPage.tsx](<../src/app/admin/(protected)/knowledge/ClientPage.tsx>).
- Modify [src/app/admin/(protected)/knowledge/layout.tsx](<../src/app/admin/(protected)/knowledge/layout.tsx>).
- Modify [src/app/admin/(protected)/knowledge/page.tsx](<../src/app/admin/(protected)/knowledge/page.tsx>).
- Modify [src/app/admin/(protected)/layout.tsx](<../src/app/admin/(protected)/layout.tsx>).
- Modify [src/app/admin/(protected)/page.tsx](<../src/app/admin/(protected)/page.tsx>).
- Add [src/app/admin/(protected)/surveys/ClientPage.tsx](<../src/app/admin/(protected)/surveys/ClientPage.tsx>).
- Modify [src/app/admin/(protected)/surveys/page.tsx](<../src/app/admin/(protected)/surveys/page.tsx>).
- Modify [src/app/admin/(protected)/users/[id]/page.tsx](<../src/app/admin/(protected)/users/[id]/page.tsx>).
- Modify [src/app/api/admin/activity/route.ts](<../src/app/api/admin/activity/route.ts>).
- Modify [src/app/api/admin/admins/route.ts](<../src/app/api/admin/admins/route.ts>).
- Modify [src/app/api/admin/alerts/process/route.ts](<../src/app/api/admin/alerts/process/route.ts>).
- Modify [src/app/api/admin/chatlogs/route.ts](<../src/app/api/admin/chatlogs/route.ts>).
- Modify [src/app/api/admin/codes/[id]/route.ts](<../src/app/api/admin/codes/[id]/route.ts>).
- Modify [src/app/api/admin/codes/route.ts](<../src/app/api/admin/codes/route.ts>).
- Modify [src/app/api/admin/contact-settings/route.ts](<../src/app/api/admin/contact-settings/route.ts>).
- Modify [src/app/api/admin/knowledge/route.ts](<../src/app/api/admin/knowledge/route.ts>).
- Modify [src/app/api/admin/knowledge/upload/route.ts](<../src/app/api/admin/knowledge/upload/route.ts>).
- Modify [src/app/api/admin/login/route.ts](<../src/app/api/admin/login/route.ts>).
- Modify [src/app/api/admin/logout/route.ts](<../src/app/api/admin/logout/route.ts>).
- Modify [src/app/api/admin/patients/[id]/activities/route.ts](<../src/app/api/admin/patients/[id]/activities/route.ts>).
- Modify [src/app/api/admin/patients/[id]/reset-pin/route.ts](<../src/app/api/admin/patients/[id]/reset-pin/route.ts>).
- Modify [src/app/api/admin/patients/[id]/route.ts](<../src/app/api/admin/patients/[id]/route.ts>).
- Modify [src/app/api/admin/patients/route.ts](<../src/app/api/admin/patients/route.ts>).
- Modify [src/app/api/admin/recordings/[id]/stream/route.ts](<../src/app/api/admin/recordings/[id]/stream/route.ts>).
- Modify [src/app/api/admin/surveys/route.ts](<../src/app/api/admin/surveys/route.ts>).
- Add [src/app/api/cron/alerts/route.ts](<../src/app/api/cron/alerts/route.ts>).
- Modify [src/app/api/patient/consent/route.ts](<../src/app/api/patient/consent/route.ts>).
- Modify [src/app/api/patient/contact/route.ts](<../src/app/api/patient/contact/route.ts>).
- Modify [src/app/api/patient/login/route.ts](<../src/app/api/patient/login/route.ts>).
- Modify [src/app/api/patient/recordings/upload/route.ts](<../src/app/api/patient/recordings/upload/route.ts>).
- Modify [src/app/api/patient/session/route.ts](<../src/app/api/patient/session/route.ts>).
- Modify [src/app/api/rag/index/route.ts](<../src/app/api/rag/index/route.ts>).
- Modify [src/app/consent/layout.tsx](<../src/app/consent/layout.tsx>).
- Modify [src/app/globals.css](<../src/app/globals.css>).
- Modify [src/app/instructions/page.tsx](<../src/app/instructions/page.tsx>).
- Modify [src/app/layout.tsx](<../src/app/layout.tsx>).
- Modify [src/app/login/page.tsx](<../src/app/login/page.tsx>).
- Modify [src/app/survey/page.tsx](<../src/app/survey/page.tsx>).
- Modify [src/app/video-recording-start/layout.tsx](<../src/app/video-recording-start/layout.tsx>).
- Modify [src/components/AdminLogoutBar.tsx](<../src/components/AdminLogoutBar.tsx>).
- Modify [src/components/AppLayout.tsx](<../src/components/AppLayout.tsx>).
- Add [src/components/BulkCodeEntry.tsx](<../src/components/BulkCodeEntry.tsx>).
- Modify [src/components/ChatWidget.tsx](<../src/components/ChatWidget.tsx>).
- Modify [src/components/ContactFailures.tsx](<../src/components/ContactFailures.tsx>).
- Add [src/components/DateOfBirthSelect.tsx](<../src/components/DateOfBirthSelect.tsx>).
- Add [src/components/EditPatient.tsx](<../src/components/EditPatient.tsx>).
- Modify [src/components/ResourceDock.tsx](<../src/components/ResourceDock.tsx>).
- Add [src/components/SessionConnectionStatus.tsx](<../src/components/SessionConnectionStatus.tsx>).
- Modify [src/hooks/useRequirePatientSession.ts](<../src/hooks/useRequirePatientSession.ts>).
- Modify [src/lib/admin-access.ts](<../src/lib/admin-access.ts>).
- Add [src/lib/alert-queue.ts](<../src/lib/alert-queue.ts>).
- Modify [src/lib/alert-rules.ts](<../src/lib/alert-rules.ts>).
- Modify [src/lib/consent.ts](<../src/lib/consent.ts>).
- Modify [src/lib/csv.ts](<../src/lib/csv.ts>).
- Add [src/lib/dob.ts](<../src/lib/dob.ts>).
- Modify [src/lib/login-security.ts](<../src/lib/login-security.ts>).
- Modify [src/lib/patient-access.ts](<../src/lib/patient-access.ts>).
- Modify [src/lib/patient-login-attempts.ts](<../src/lib/patient-login-attempts.ts>).
- Modify [src/lib/study-time.ts](<../src/lib/study-time.ts>).
- Modify [src/lib/videoStorage.ts](<../src/lib/videoStorage.ts>).
- Add [tests/flow-admin-reliability.test.cjs](<../tests/flow-admin-reliability.test.cjs>).
- Modify [tests/load-ts.cjs](<../tests/load-ts.cjs>).
- Modify [tests/patient-accounts.test.cjs](<../tests/patient-accounts.test.cjs>).
- Modify [tests/patient-id-pin-login.test.cjs](<../tests/patient-id-pin-login.test.cjs>).
- Modify [tests/phase1-security.test.cjs](<../tests/phase1-security.test.cjs>).
- Modify [tests/phase3-study.test.cjs](<../tests/phase3-study.test.cjs>).
- Add [vercel.json](<../vercel.json>).
