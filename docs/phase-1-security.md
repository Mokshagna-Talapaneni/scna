# Phase 1 — Security and roles

Branch: `phase-1-security-roles`. Local implementation only; no commit, push, deployment, database migration, or live service operation was performed. All automated fixtures are fake.

## Behavior and review notes

- Admin sessions carry `ADMIN` or `SUB_ADMIN`, issued-at and expiry claims in Unix seconds. Patient sessions also expire. Both verifiers reject malformed MACs and claims; Node uses `timingSafeEqual`, Edge uses Web Crypto HMAC verification. Old cookies without expiry/role stop working and require sign-in.
- `requireRole()` checks current database membership and role. Every protected admin API export uses `withAdmin()`; the public login endpoint calls `requireRole()` only after verifying credentials. Data-fetching server pages also authorize themselves, independently of parent layouts.
- SUB_ADMIN can read patient data, stream/download recordings, export, create patients, reset PINs and add codes. Profile edits and code invalidation are ADMIN-only, as they are outside the SUB_ADMIN allowlist. Admin accounts, knowledge editing/indexing, contact changes, audit logs and unlock operations are ADMIN-only. Alert acknowledgements/resolution will use both roles when those routes are introduced in Phase 3; no alert workflow exists yet.
- Audit records retain actor ID and role snapshots after account deletion. Views, streams, downloads, exports and mutations record an attempted operation before accessing data and a result afterward. No PINs, passwords, chat contents, names or DOBs are copied into audit rows. Collection views identify the resource and supplied patient/session filter. If audit persistence fails before an operation, access fails closed. An interrupted request can retain only its `_REQUESTED` event; a mutation whose final audit write fails may have succeeded and must be checked before retrying.
- Login limits use atomic PostgreSQL upserts shared by Vercel instances: five account attempts and 30 source-IP attempts per 15-minute window. Exceeding the account budget starts a temporary 15-minute lock. Successful login clears the account counter, not the IP budget. Every login failure has the same 401 and message. On Vercel, only the platform-controlled `x-vercel-forwarded-for` header supplies the source IP; outside Vercel all requests share a conservative local bucket. ADMIN can unlock an account at `/admin/security`; the independent IP budget still applies.
- Public login no longer provisions accounts. Existing admins are retained by the migration. To provision the first ADMIN on an empty database, an operator can run `node prisma/create-admin.js` using already-configured `INIT_ADMIN_EMAIL`, `INIT_ADMIN_PASSWORD` and database variables. The command creates only an admin and prints no credentials. Do not put secrets in commands, chat, fixtures or commits.
- Recording metadata accepts only PENDING, FAILED or PERMISSION_DENIED. It rejects browser-provided storage locations and UPLOADED claims. The server creates the ID; upload tokens authorize exactly `recordings/<id>.webm`, require ownership, prohibit overwrite/random suffixes and limit uploads to 300 MiB. MediaRecorder requests 800 kbps video + 64 kbps audio, stops near the size limit, and checks the resulting blob size.
- `handleUpload` validates completion callback signatures. Authentication is inside `onBeforeGenerateToken`, not outside `handleUpload`, since Vercel callbacks have no patient cookie. The signed `tokenPayload` identifies the record, owner and expected path. Callback retries for the same completed path are idempotent. The browser waits for server confirmation and does not falsely mark a pending upload saved.
- Streaming and downloads use private `get(pathname, ...)`, never browser URLs or a server-side upload. Responses have `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. Download filenames contain no patient ID. Playback serves a complete stream; HTTP range seeking is not advertised by this implementation.
- Historical recording rows with a valid `storageKey` within `recordings/` remain accessible from the configured private store. URL-only rows are unavailable until an operator verifies and backfills the correct pathname. Unverified legacy URL metadata is deliberately not converted into trusted paths automatically.
- `/api/chat` is removed. `/api/chat/rag` requires an active patient account/session and ignores client-supplied identity. Limits: 2,000 characters per message, 20 messages, 32 KiB request body, 200 characters of page context. The clinical system prompt is unchanged.
- CSV/TXT export buttons now fetch exports from the authorized server routes (`?export=csv` or `?export=txt`). Exports use current filters and the same row caps as the listing endpoint; they are not unbounded full-database extracts. CSV column names reflect flattened server fields. Every cell is quoted; formula prefixes and leading whitespace/control-character variants are escaped. Timestamp columns use StudySettings.timezone. DOB and assignedFor are calendar dates and remain dates, not shifted instants.
- Seed execution refuses production before loading the database client, requires explicit credentials and never prints them. Seed data remains fake.
- Poppins, color, shape, shadow, focus and reduced-motion foundations are defined. Full visual application and site-wide contrast remediation remain Phase 4. Success/error foreground variants are included because the supplied status colors are not AA text colors on their pale backgrounds.

## Migration

[20261202120000_phase1_security/migration.sql](../prisma/migrations/20261202120000_phase1_security/migration.sql) adds:

1. `AdminRole` and `AdminUser.role`: existing accounts become ADMIN; future accounts default SUB_ADMIN.
2. PENDING in `VideoRecordingStatus`.
3. `AuditLog`, indexed by time/ID and actor/time, with no cascading foreign key to admin accounts.
4. `LoginThrottle`, indexed by lock expiry.

No study or survey wording/data columns are changed. Apply this migration before serving the new code. Do not use `db push` as a substitute. Because existing cookies become invalid, users will need to sign in again.

For a fake-data test database only:

```sh
npm ci
npx prisma generate
npx prisma validate
npx prisma migrate deploy
npm run test:security
npx tsc --noEmit
npm run lint
npx next build --webpack
```

The repository's existing `npm run build` also deploys migrations. Validation used `next build --webpack` directly to avoid applying migrations. No real database or Blob/email/SMS/OpenAI service was used for automated tests. Signed callback delivery must be tested on a Vercel preview or a reachable development callback URL; a browser upload alone does not test callback persistence.

## Manual checklist (fake data only)

- [ ] Apply migrations to a disposable PostgreSQL database containing fake fixtures. Confirm existing admins retain ADMIN, new accounts default SUB_ADMIN, and the audit/throttle indexes exist.
- [ ] Sign in as ADMIN and SUB_ADMIN. Inspect cookies: HttpOnly, SameSite=Lax, Secure in production; claims include role/expiry as appropriate. Expired, malformed, old-format, wrong-role and tampered cookies fail.
- [ ] Delete/demote a fake admin from a different ADMIN account. Its existing cookie immediately loses protected API and data-page access. Concurrent deletes/demotions cannot remove the last ADMIN. Self-removal and self-role changes are rejected.
- [ ] As SUB_ADMIN, view patients/history/surveys/chats/recordings, create a fake patient, reset its PIN, add codes, export CSV/TXT, stream and download. Verify each allowed action works.
- [ ] As SUB_ADMIN, invoke every forbidden API directly: admin creation/deletion/role changes, contact PUT, knowledge POST/upload, `/api/rag/index`, patient PATCH, code invalidation, audit and unlock. Expect 403; unavailable navigation/actions are hidden.
- [ ] Open ADMIN-only URLs directly as SUB_ADMIN; expect a safe redirect. Anonymous API requests return 401, and anonymous pages redirect to login.
- [ ] Compare login responses for malformed input, unknown account, wrong DOB/PIN/password, inactive account, lockout and rate limit. All failures must have the same message/status.
- [ ] Use parallel failed login requests against one fake account from multiple instances. Verify the shared attempt budget, temporary lock, expiry and ADMIN unlock. Alternate fake patient's name/ID to verify canonical account throttling. Spoofed `x-forwarded-for` must not reset the Vercel IP budget.
- [ ] Review `/admin/audit` after views, edits, streams, downloads and exports. Confirm actor/role/action/target/timestamp, pagination and Phoenix times. Remove a fake actor account and confirm its audit rows survive.
- [ ] Make audit storage unavailable in the disposable environment; verify reads/exports/mutations do not proceed without a requested-event record. Restore storage before continuing.
- [ ] Request a PENDING recording while signed in. Verify it belongs to the authenticated patient/session and contains no browser-supplied path.
- [ ] Attempt upload token requests while anonymous, with another fake patient's recording ID, arbitrary paths, traversal, wrong extensions or expired sessions. All fail.
- [ ] Upload a small fake WebM. Verify signed callback sets only the matching record UPLOADED with its actual pathname. Repeat the callback; no duplicate recording is created. Unsigned/invalid callbacks and callback/path mismatches fail.
- [ ] Try claiming UPLOADED or supplying storageUrl/storageKey to the metadata API; expect rejection. Try wrong content types, overwrite and files over 300 MiB; expect rejection.
- [ ] Interrupt an upload and delay its callback. Confirm the UI reports failure or pending confirmation, never falsely “saved.” Verify local testing has a publicly reachable callback URL.
- [ ] Stream/download as both admin roles; verify no-store/nosniff and a filename without patient IDs. Anonymous requests fail. Verify a historical trusted pathname and a URL-only legacy row behave as documented above.
- [ ] Call removed `/api/chat`; expect 404. Call RAG anonymously with a fake patientContext; expect 401. With patient A signed in and patient B in the body, logs must belong to A. Oversized/malformed messages must fail before retrieval.
- [ ] Export fake values beginning with `=`, `+`, `-`, `@`, whitespace/tab prefixes, quotes, commas and newlines. Open the CSV in a spreadsheet and verify they remain literal text. Confirm filters, row limits and EXPORT audit entries.
- [ ] Set the test StudySettings.timezone to America/Phoenix and inspect a UTC timestamp near midnight. Display/export must show the Phoenix date/time; DOB and assignedFor must remain calendar dates.
- [ ] Run seed with NODE_ENV=production or VERCEL_ENV=production; it must refuse before any database connection. Run without explicit local credentials; it must refuse. No seed/provisioning command prints credentials.
- [ ] Keyboard-test new audit/security/admin controls and focus outlines; enable reduced motion and verify animations stop. Check the Poppins font loads. Full redesign is deferred to Phase 4.

## Validation results

- Passed: 57 focused tests using Node's test runner, fake fixtures and mocked external services. Coverage includes actual Node/Edge token verification, protected-route authentication, SUB_ADMIN denials, deleted/demoted admins, audited exports, audit failure behavior, generic login errors, throttle key/query shape, chat identity/length checks, recording ownership/path constraints, the SDK's unsigned callback rejection, CSV escaping, timezone boundaries and production seed refusal.
- Passed: Prisma 5.20 client generation and schema validation. Validation used dummy connection strings and did not connect to a database.
- Passed: TypeScript checking and Next.js 16.0.10 production webpack build, including generated route/page types. The build exposed pre-existing synchronous-or-Promise dynamic parameter types; affected admin pages/routes now use the required Promise form.
- Passed: ESLint over all source, Prisma scripts and tests.
- Not run: applying migrations, PostgreSQL-backed concurrency/lockout checks, real Blob callbacks/playback or browser camera flows. The checklist above covers these preview checks. Full integration/E2E coverage remains Phase 5.
- The build reports an existing non-blocking `baseline-browser-mapping` freshness warning. Dependencies were not upgraded as part of this phase.
- A temporary, checksum-verified Node runtime and temporary JavaScript Git tool were used because native Node/Git were unavailable. They live outside the repository. No dependency versions or system installations were changed.

The callback implementation follows Vercel's [client upload contract](https://vercel.com/docs/vercel-blob/client-upload); private reads use the [Blob SDK get API](https://vercel.com/docs/vercel-blob/using-blob-sdk#get).

## Changed files

[Complete source diff against branch HEAD](./phase-1.patch). All new implementation files are included in full in the patch. Documentation is delivered separately in this file.

- Modify [package.json](<../package.json>).
- Add [prisma/create-admin.js](<../prisma/create-admin.js>).
- Add [prisma/migrations/20261202120000_phase1_security/migration.sql](<../prisma/migrations/20261202120000_phase1_security/migration.sql>).
- Modify [prisma/schema.prisma](<../prisma/schema.prisma>).
- Modify [prisma/seed.js](<../prisma/seed.js>).
- Modify [src/app/admin/(protected)/activity/chatlogs/[id]/page.tsx](<../src/app/admin/(protected)/activity/chatlogs/[id]/page.tsx>).
- Modify [src/app/admin/(protected)/activity/page.tsx](<../src/app/admin/(protected)/activity/page.tsx>).
- Modify [src/app/admin/(protected)/activity/recordings/[id]/RecordingSessionViewer.tsx](<../src/app/admin/(protected)/activity/recordings/[id]/RecordingSessionViewer.tsx>).
- Modify [src/app/admin/(protected)/activity/recordings/[id]/page.tsx](<../src/app/admin/(protected)/activity/recordings/[id]/page.tsx>).
- Add [src/app/admin/(protected)/admins/layout.tsx](<../src/app/admin/(protected)/admins/layout.tsx>).
- Modify [src/app/admin/(protected)/admins/page.tsx](<../src/app/admin/(protected)/admins/page.tsx>).
- Add [src/app/admin/(protected)/audit/page.tsx](<../src/app/admin/(protected)/audit/page.tsx>).
- Modify [src/app/admin/(protected)/chatlogs/page.tsx](<../src/app/admin/(protected)/chatlogs/page.tsx>).
- Modify [src/app/admin/(protected)/codes/[id]/page.tsx](<../src/app/admin/(protected)/codes/[id]/page.tsx>).
- Modify [src/app/admin/(protected)/codes/page.tsx](<../src/app/admin/(protected)/codes/page.tsx>).
- Add [src/app/admin/(protected)/contact/layout.tsx](<../src/app/admin/(protected)/contact/layout.tsx>).
- Modify [src/app/admin/(protected)/dashboard/page.tsx](<../src/app/admin/(protected)/dashboard/page.tsx>).
- Add [src/app/admin/(protected)/knowledge/layout.tsx](<../src/app/admin/(protected)/knowledge/layout.tsx>).
- Modify [src/app/admin/(protected)/knowledge/page.tsx](<../src/app/admin/(protected)/knowledge/page.tsx>).
- Modify [src/app/admin/(protected)/layout.tsx](<../src/app/admin/(protected)/layout.tsx>).
- Modify [src/app/admin/(protected)/page.tsx](<../src/app/admin/(protected)/page.tsx>).
- Modify [src/app/admin/(protected)/recordings/[id]/page.tsx](<../src/app/admin/(protected)/recordings/[id]/page.tsx>).
- Modify [src/app/admin/(protected)/recordings/page.tsx](<../src/app/admin/(protected)/recordings/page.tsx>).
- Add [src/app/admin/(protected)/security/layout.tsx](<../src/app/admin/(protected)/security/layout.tsx>).
- Add [src/app/admin/(protected)/security/page.tsx](<../src/app/admin/(protected)/security/page.tsx>).
- Modify [src/app/admin/(protected)/surveys/page.tsx](<../src/app/admin/(protected)/surveys/page.tsx>).
- Modify [src/app/admin/(protected)/users/[id]/page.tsx](<../src/app/admin/(protected)/users/[id]/page.tsx>).
- Modify [src/app/api/admin/activity/route.ts](<../src/app/api/admin/activity/route.ts>).
- Modify [src/app/api/admin/admins/[id]/route.ts](<../src/app/api/admin/admins/[id]/route.ts>).
- Modify [src/app/api/admin/admins/route.ts](<../src/app/api/admin/admins/route.ts>).
- Add [src/app/api/admin/audit/route.ts](<../src/app/api/admin/audit/route.ts>).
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
- Modify [src/app/api/admin/recordings/[id]/download/route.ts](<../src/app/api/admin/recordings/[id]/download/route.ts>).
- Modify [src/app/api/admin/recordings/[id]/stream/route.ts](<../src/app/api/admin/recordings/[id]/stream/route.ts>).
- Modify [src/app/api/admin/surveys/route.ts](<../src/app/api/admin/surveys/route.ts>).
- Add [src/app/api/admin/unlock/route.ts](<../src/app/api/admin/unlock/route.ts>).
- Modify [src/app/api/chat/rag/route.ts](<../src/app/api/chat/rag/route.ts>).
- Delete [src/app/api/chat/route.ts](<../src/app/api/chat/route.ts>).
- Modify [src/app/api/patient/login/route.ts](<../src/app/api/patient/login/route.ts>).
- Modify [src/app/api/patient/recordings/route.ts](<../src/app/api/patient/recordings/route.ts>).
- Modify [src/app/api/patient/recordings/upload/route.ts](<../src/app/api/patient/recordings/upload/route.ts>).
- Modify [src/app/api/rag/index/route.ts](<../src/app/api/rag/index/route.ts>).
- Modify [src/app/globals.css](<../src/app/globals.css>).
- Modify [src/app/layout.tsx](<../src/app/layout.tsx>).
- Modify [src/components/AdminLogoutBar.tsx](<../src/components/AdminLogoutBar.tsx>).
- Add [src/components/AdminSessionContext.tsx](<../src/components/AdminSessionContext.tsx>).
- Modify [src/components/RecordingWidget.tsx](<../src/components/RecordingWidget.tsx>).
- Add [src/lib/admin-access.ts](<../src/lib/admin-access.ts>).
- Add [src/lib/admin-export.ts](<../src/lib/admin-export.ts>).
- Modify [src/lib/auth-edge.ts](<../src/lib/auth-edge.ts>).
- Modify [src/lib/auth.ts](<../src/lib/auth.ts>).
- Add [src/lib/csv.ts](<../src/lib/csv.ts>).
- Add [src/lib/login-security.ts](<../src/lib/login-security.ts>).
- Add [src/lib/request-body.ts](<../src/lib/request-body.ts>).
- Add [src/lib/session.ts](<../src/lib/session.ts>).
- Add [src/lib/study-time.ts](<../src/lib/study-time.ts>).
- Modify [src/lib/videoStorage.ts](<../src/lib/videoStorage.ts>).
- Add [tests/load-ts.cjs](<../tests/load-ts.cjs>).
- Add [tests/phase1-security.test.cjs](<../tests/phase1-security.test.cjs>).
