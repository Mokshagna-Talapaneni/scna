# Neuromodulation Treatment Assistant

Patient-facing neuromodulation instruction portal with an admin console, session logging, and a safety-first RAG chatbot over admin-managed study materials.

## What it does
- Patient portal: login, consent, camera preview, step-by-step instructions, session survey, and exit checklist.
- Admin portal: manage patients and codes, review activity, surveys, recordings, chat logs, contact settings, and knowledge sources.
- Chatbot: OpenAI chat completions with retrieval from approved study materials (RAG).
- Video recording: browser MediaRecorder uploads to Vercel Blob and links to admin review.

## Key routes

### Patient flow
- `/` -> `/login`
- `/login` -> `/consent` -> `/video-recording-start` -> `/instructions` -> `/survey` -> `/exit`
- `/resources` hosts static FAQ and study info.
- Chat widget uses `/api/chat/rag` and is hidden on `/admin/*` routes.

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

## Auth and local defaults
- Patient login: Patient ID + 4-digit PIN.
- Admin login: `/admin/login`.
- Local seed defaults:
  - Patient: ID `patient001`, PIN from the explicitly configured local `SEED_PATIENT_PIN`
  - Admin: email `admin@example.com`, password `adminpass` (override with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)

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
- `POSTGRES_URL` (required)
- `AUTH_SECRET` (required)
- `OPENAI_API_KEY` (required)
- `CHAT_MODEL` (optional)
- `EMBEDDING_MODEL` (optional)
- `BLOB_READ_WRITE_TOKEN` (required for recordings)
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (required for contact email)
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (required for SMS)
- `INIT_ADMIN_EMAIL`, `INIT_ADMIN_PASSWORD` (optional: creates first admin on boot)
