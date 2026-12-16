# Sleep & Circadian Neuromodulation Assistant

Patient-facing neuromodulation instruction portal with an admin console, session logging, and a safety-first RAG chatbot over admin-managed study materials.

## What it does
- Patient portal: login, consent, camera preview, step-by-step instructions, before/after-treatment surveys, and exit checklist.
- Admin portal: manage patients and codes, review activity, surveys, recordings, chat logs, contact settings, and knowledge sources.
- Chatbot: OpenAI chat completions with retrieval from approved study materials (RAG).
- Video recording: browser MediaRecorder uploads to Vercel Blob and links to admin review.

## Key routes

### Patient flow
- `/` -> `/login`
- `/login` -> `/consent` -> `/video-recording-start` -> `/before-treatment-survey` -> `/instructions` -> `/survey` -> `/exit`
- `/resources` hosts static FAQ and study info.
- Chat widget uses `/api/chat/rag` and is hidden on `/login`, `/exit`, and `/admin/*` routes.

### Admin flow
- `/admin/login` -> `/admin`
- Tools: `/admin/codes`, `/admin/activity`, `/admin/recordings`, `/admin/chatlogs`, `/admin/surveys`, `/admin/contact`, `/admin/knowledge`, `/admin/admins`
- Alerts dashboard: `/admin/dashboard` (low codes + inactive patients)

## Quick start

1. Install dependencies:
   - `npm install`
2. Configure env vars (see list below).
3. Apply database migrations:
   - `npx prisma migrate dev`
4. (Optional) Seed local data:
   - `npm run db:seed`
5. Start the app:
   - `npm run dev`

## Authentication and local setup

- Patient login: Patient ID + Date of Birth + 4-digit PIN. Dates are entered with Month, Day, Year selects. Names cannot be used to log in.
- Patient failed-attempt budgets: 10 per ID or 30 per IP within 15 minutes. Admin budgets: 10 failures per email or IP. Successful credentials do not count. No lockout/unlock workflow exists.
- Admin login: `/admin/login`. Provision an administrator explicitly with `node prisma/create-admin.js`, using configured `INIT_ADMIN_EMAIL` and `INIT_ADMIN_PASSWORD`. Public login never provisions accounts.
- Local fake-data seed requires `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and `SEED_PATIENT_PIN`; no default passwords. Production seeding is blocked.
- In production, the IRB consent placeholders block continuing until approved text and versions are configured. Do not substitute invented study text.

## Chatbot (RAG)
- Endpoint: `POST /api/chat/rag`
- Models:
  - Chat: `CHAT_MODEL` (default `gpt-4o-mini`)
  - Embeddings: `EMBEDDING_MODEL` (default `text-embedding-3-small`)
- RAG process:
  - Knowledge sources live in `KnowledgeDocument` and `KnowledgeChunk`.
  - Admins add sources at `/admin/knowledge` (TEXT, URL, PDF).
  - PDF/text sources are chunked (850 words, 120 overlap), embedded, and retrieved by cosine similarity (topK = 6).
  - If no relevant material is found, the chatbot returns a safety fallback.
- Logs:
  - All chat turns are stored in `ChatLog` with `page`, `modelName`, and `retrievedChunks`.
  - Admin views: `/admin/chatlogs` and `/admin/activity/chatlogs/[assignmentId]`.

## Contact study team
- Patients send messages from `/instructions` via POST `/api/patient/contact`.
- Delivery uses Resend (email) + Twilio (SMS).
- Admin-configured destination: `/admin/contact`.

## Video recording
- Recording starts when `/instructions` loads and stops after the final step.
- Upload flow:
  - Client uploads to Vercel Blob using `/api/patient/recordings/upload`.
  - Metadata saved via `/api/patient/recordings`.
- Admin access:
  - `/admin/recordings` and `/admin/recordings/[id]`
  - Activity detail: `/admin/activity/recordings/[assignmentId]`
- Storage uses `access: private` for Vercel Blob (requires a Private Blob store in Vercel and `@vercel/blob >= 2.3.0`), and admin playback/download streams through authenticated `/api/admin/recordings/[id]/*` routes.

## Sessions, codes, and surveys
- A daily stimulation code is assigned on patient login (`/api/patient/login`).
- Patients can request a replacement code on `/instructions` (PATCH `/api/patient/code`).
- Survey submission (`/api/patient/survey`) marks the code as redeemed and logs a session completion event.
- Activity timeline lives at `/admin/activity`.

## Environment variables
- `DATABASE_URL` (direct PostgreSQL connection for migrations)
- `DATABASE_URL_POOLED` (application PostgreSQL connection)
- `AUTH_SECRET` (required)
- `OPENAI_API_KEY` (required)
- `CHAT_MODEL` (optional)
- `EMBEDDING_MODEL` (optional)
- `BLOB_READ_WRITE_TOKEN` (required for recordings)
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (required for contact email)
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (required for SMS)
- `CRON_SECRET` (required for authenticated alert cron calls)
- `INIT_ADMIN_EMAIL`, `INIT_ADMIN_PASSWORD` (explicit admin provisioning command only)

## Display and alert processing

Displayed dates use MM/DD/YYYY. Times use 12-hour hours/minutes with AM/PM in StudySettings.timezone (America/Phoenix). Date-only DOB values retain their calendar day; API values remain YYYY-MM-DD/ISO timestamps.

`vercel.json` schedules `/api/cron/alerts` every ten minutes. Vercel supplies `Authorization: Bearer <CRON_SECRET>`. The cron and the ADMIN retry action share the same pending-survey and failed/pending email processing. Set the secret through deployment configuration, never source control. The deployment plan must support sub-daily cron schedules.

Patient history is `/admin/users/[id]`. Both staff roles can edit first name, last name and DOB, reset PINs, and change active status. Account administration and destructive operations remain ADMIN-only.

## Phase 4 interface and session continuity

The participant UI uses the Poppins/navy/teal design system, a sticky session-progress header, persistent study-team contact, high-contrast preference and an offline banner. Camera, survey, instructions and exit routes retain their existing URLs. Consent and validated survey text are unchanged.

The admin workspace includes role-aware navigation, Patient ID search, summary cards, recent sessions, alert inbox and patient timelines. Patient history shows adherence against **explicit ADMIN-entered planned dates**, not an assumed daily schedule. No planned dates means expected/missed counts are unknown, not zero adherence.

Apply `20261204120000_phase4_experience` before serving this version. It adds instruction-step/completion metadata, a unique upload retry identifier and PlannedSession dates. Existing in-progress sessions have no saved instruction index from earlier versions; schedule the rollout between participant sessions rather than inferring a treatment step.

Instruction navigation is saved server-side. Refresh returns to the saved step; completed survey answers are never loaded into an editable survey. Video uploads show progress and make up to three application-level attempts using one pending recording ID; explicit retry and continuation without a saved recording are available on failure. Browsers warn before leaving while a recording is unsaved. A forced tab/browser close can still discard unsaved in-memory video; instruction resume is not video-byte recovery.

See [Phase 4 handoff](docs/phase-4-branding-redesign.md) for files, migration details, checks and fake-data manual testing.

## Phase 5 reliability

Run `npm test` for the fake-data unit and API-handler integration tests. See the
[Phase 5 handoff](docs/phase-5-reliability.md) for the browser test, authenticated
health probe, and manual checks.
