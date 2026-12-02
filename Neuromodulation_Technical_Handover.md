# Neuromodulation Treatment Assistant – Technical Handover

## Stack Overview
- Next.js (App Router) + TypeScript
- Prisma ORM + PostgreSQL (Vercel Postgres in production)
- Vercel hosting
- Vercel Blob for video storage
- Resend (email), Twilio (SMS)
- OpenAI-based chatbot with retrieval-augmented generation (RAG)

## Application Structure and UI Flow

### Patient-facing pages
- `/` redirects to `/login`.
- `/login` (Patient Information)
  - Patient enters patient ID (or full name), DOB, and 4-digit PIN.
  - POST `/api/patient/login` sets patient session cookie and assigns today's code.
  - On success, navigates to `/consent`.
- `/consent`
  - Static consent text with checkbox.
  - On accept, navigates to `/video-recording-start`.
- `/video-recording-start`
  - Camera preview + consent choice stored in `localStorage` (`videoRecordingConsent`).
  - If consented, starts preview only (no upload yet), then navigates to `/instructions`.
- `/instructions`
  - Step-by-step instruction carousel with images.
  - Embedded `RecordingWidget` starts recording while instructions run.
  - "Today's Code" panel fetches `/api/patient/code` and can refresh with PATCH.
  - "Contact Study Team" modal sends POST `/api/patient/contact`.
  - On final step, stops recording and navigates to `/survey`.
- `/survey`
  - After-treatment survey; POST `/api/patient/survey`.
  - On submit, navigates to `/exit`.
- `/exit`
  - Session completion checklist.
- `/resources`
  - Static FAQ and study information.
- Floating UI in the root layout
  - Chat widget (bottom-right) uses `/api/chat/rag` and is hidden on `/admin` routes.
  - Resource dock links to `/resources` sections and is hidden on `/admin` routes.

### Admin-facing pages
- `/admin/login` (admin sign-in)
  - POST `/api/admin/login` sets admin session cookie.
- `/admin` (admin home)
  - Navigation cards to admin tools + alerts summary (low codes, inactive patients, chat quota warnings).
- `/admin/dashboard`
  - Alerts dashboard for low remaining codes + inactive patients.
- `/admin/codes`
  - Patient list and code management entry point.
- `/admin/codes/[id]`
  - Manage a single patient's stimulation codes and history.
- `/admin/activity`
  - Unified timeline of assignments, surveys, recordings, and chat.
  - Links to `/admin/activity/chatlogs/[assignmentId]` and `/admin/activity/recordings/[assignmentId]`.
- `/admin/chatlogs`
  - Filterable chat logs with CSV/TXT export.
- `/admin/recordings`
  - Recording list with secure stream/download links.
- `/admin/recordings/[id]`
  - Recording detail + secure stream.
- `/admin/surveys`
  - Filterable survey responses.
- `/admin/contact`
  - Configure email/phone destinations for patient emergency messages.
- `/admin/knowledge`
  - Manage chatbot knowledge sources (text, URL references, PDF uploads) and trigger indexing.
- `/admin/admins`
  - Create/remove admin users.

### UI Flow Diagram (high-level)
```mermaid
flowchart TD
  A[/\/ (redirect)/] --> B[/login/]
  B -->|POST /api/patient/login| C[/consent/]
  C --> D[/video-recording-start/]
  D --> E[/instructions/]
  E -->|POST /api/patient/code| E
  E -->|POST /api/patient/contact| E
  E --> F[/survey/]
  F -->|POST /api/patient/survey| G[/exit/]
  E -. floating .-> H[Chat widget: /api/chat/rag]
  E -. floating .-> I[Resource dock: /resources]
  J[/admin/login/] -->|POST /api/admin/login| K[/admin/]
  K --> L[/admin/dashboard/]
  K --> M[/admin/codes/ + /admin/codes/[id]/]
  K --> N[/admin/activity/ + detail pages]
  K --> O[/admin/chatlogs/]
  K --> P[/admin/recordings/ + /admin/recordings/[id]/]
  K --> Q[/admin/surveys/]
  K --> R[/admin/contact/]
  K --> S[/admin/knowledge/]
  K --> T[/admin/admins/]
```

## Authentication
- Patients authenticate via Patient ID (or name) + DOB + 4-digit PIN.
- Patient session cookie is set server-side after login; all patient APIs read it.
- Admin routes are protected by session cookies and middleware checks.
- Admin accounts are created via `/admin/admins` (or seeded/INIT_* on first run).

## Stimulation Code System
- Codes are pre-entered by admins per patient (no auto-generation).
- Each patient gets one daily code assignment, based on study timezone.
- Assignment mode (sequential vs random) is stored in `StudySettings`.
- Patients can request a replacement code (PATCH `/api/patient/code`), which marks the old code as `USED` and assigns a new one.

## Database Models

### Enums
- `CodeStatus`: `AVAILABLE`, `ASSIGNED`, `USED`, `INACTIVE`
- `CodeAssignmentStatus`: `ACTIVE`, `EXPIRED`, `REDEEMED`, `CANCELLED`
- `AssignmentMode`: `SEQUENTIAL`, `RANDOM`
- `PatientStatus`: `ACTIVE`, `INACTIVE`
- `ActivityType`: `LOGIN`, `CODE_ASSIGNED`, `SESSION_COMPLETE`
- `ChatRole`: `user`, `assistant`
- `DocumentSourceType`: `TEXT`, `URL`, `PDF`
- `VideoRecordingStatus`: `UPLOADED`, `FAILED`, `PERMISSION_DENIED`

### Models (field signatures)
| Model | Key fields (type; defaults/uniques) | Relations / notes |
| --- | --- | --- |
| `Patient` | `id: String (cuid, PK)`; `patientId: String (unique)`; `firstName: String?`; `lastName: String?`; `dob: DateTime`; `pinHash: String`; `status: PatientStatus (default ACTIVE)`; `lastLoginAt: DateTime?`; `createdAt: DateTime (default now)`; `updatedAt: DateTime (@updatedAt)` | `codeAssignments`, `codes`, `contactMessages`, `outboundMessages`, `chatLogs`, `activities`, `recordings`, `surveyResponses` |
| `AdminUser` | `id: String (cuid, PK)`; `email: String (unique)`; `passwordHash: String`; `name: String?`; `createdAt: DateTime (default now)`; `updatedAt: DateTime (@updatedAt)` | `outboundMessages` |
| `StimulationCode` | `id: String (cuid, PK)`; `code: String`; `label: String?`; `status: CodeStatus (default AVAILABLE)`; `sequenceOrder: Int?`; `patientId: String (FK -> Patient)`; `createdAt: DateTime (default now)`; `updatedAt: DateTime (@updatedAt)` | `assignments`, `patient`; unique `(patientId, code)` |
| `CodeAssignment` | `id: String (cuid, PK)`; `patientId: String (FK -> Patient)`; `codeId: String (FK -> StimulationCode)`; `assignedAt: DateTime (default now)`; `assignedFor: DateTime`; `redeemedAt: DateTime?`; `status: CodeAssignmentStatus (default ACTIVE)`; `modeUsed: AssignmentMode?` | `patient`, `code`, `chatLogs`, `recordings`, `surveyResponses`; unique `(patientId, assignedFor)` |
| `ContactSettings` | `id: String (cuid, PK)`; `studyEmail: String`; `studyPhone: String`; `assignmentMode: AssignmentMode (default SEQUENTIAL)`; `createdAt: DateTime (default now)`; `updatedAt: DateTime (@updatedAt)` | Single record expected (`id = "default-contact"`). |
| `ContactMessage` | `id: String (cuid, PK)`; `patientId: String? (FK -> Patient)`; `message: String`; `deliveredEmail: Boolean (default false)`; `deliveredSms: Boolean (default false)`; `createdAt: DateTime (default now)`; `studyEmail: String?`; `studyPhone: String?` | `patient` |
| `OutboundMessage` | `id: String (cuid, PK)`; `adminId: String? (FK -> AdminUser)`; `patientId: String? (FK -> Patient)`; `body: String`; `providerMessageId: String?`; `delivered: Boolean (default false)`; `createdAt: DateTime (default now)` | `admin`, `patient` |
| `ChatLog` | `id: String (cuid, PK)`; `patientId: String? (FK -> Patient)`; `codeAssignmentId: String? (FK -> CodeAssignment)`; `role: ChatRole`; `content: String`; `page: String?`; `retrievedChunks: Json?`; `modelName: String?`; `responseLatencyMs: Int?`; `createdAt: DateTime (default now)` | `patient`, `codeAssignment` |
| `PatientActivity` | `id: String (cuid, PK)`; `patientId: String (FK -> Patient)`; `type: ActivityType`; `note: String?`; `createdAt: DateTime (default now)` | `patient` |
| `VideoRecording` | `id: String (cuid, PK)`; `patientId: String (FK -> Patient)`; `codeAssignmentId: String? (FK -> CodeAssignment)`; `sessionStartedAt: DateTime`; `sessionEndedAt: DateTime?`; `durationSec: Int?`; `status: VideoRecordingStatus`; `storageKey: String?`; `storageUrl: String?`; `failureReason: String?`; `createdAt: DateTime (default now)` | `patient`, `codeAssignment` |
| `StudySettings` | `id: String (cuid, PK)`; `assignmentMode: AssignmentMode (default SEQUENTIAL)`; `timezone: String (default "America/Phoenix")`; `lowCodeThreshold: Int (default 3)`; `inactiveDaysThreshold: Int (default 7)`; `chatQuotaExceededAt: DateTime?`; `createdAt: DateTime (default now)`; `updatedAt: DateTime (@updatedAt)` | Usually a single record; local seed uses `id = "default-settings"`. |
| `SurveyResponse` | `id: String (cuid, PK)`; `patientId: String (FK -> Patient)`; `codeAssignmentId: String? (FK -> CodeAssignment)`; `painScore: Int`; `itchingScore: Int`; `headacheScore: Int`; `fatigueScore: Int`; `dizzinessScore: Int`; `otherEffect1Label: String?`; `otherEffect1Score: Int?`; `otherEffect2Label: String?`; `otherEffect2Score: Int?`; `otherEffect3Label: String?`; `otherEffect3Score: Int?`; `createdAt: DateTime (default now)`; `updatedAt: DateTime (@updatedAt)` | `patient`, `codeAssignment` |
| `KnowledgeDocument` | `id: String (cuid, PK)`; `title: String`; `sourceType: DocumentSourceType (default TEXT)`; `contentText: String?`; `sourceUrl: String?`; `enabled: Boolean (default true)`; `createdAt: DateTime (default now)`; `updatedAt: DateTime (@updatedAt)` | `chunks` |
| `KnowledgeChunk` | `id: String (cuid, PK)`; `documentId: String (FK -> KnowledgeDocument)`; `chunkIndex: Int`; `content: String`; `embedding: Float[]`; `createdAt: DateTime (default now)` | `document`; unique `(documentId, chunkIndex)` |

## Video Recording
- The `RecordingWidget` starts MediaRecorder in `/instructions` and uploads to Vercel Blob.
- Upload flow:
  - Browser uploads to Vercel Blob using `/api/patient/recordings/upload` as the upload handler.
  - Metadata is saved via `/api/patient/recordings` with storage URL/key.
- Admin access:
  - Streams and downloads are served via `/api/admin/recordings/[id]/stream` and `/api/admin/recordings/[id]/download`.
  - Admin UI entry points: `/admin/recordings`, `/admin/recordings/[id]`, and `/admin/activity/recordings/[assignmentId]`.
- Storage uses `access: private` for Vercel Blob (`*.private.blob.vercel-storage.com`), requiring a Private Blob store in Vercel (`vercel blob create-store ... --access private`) and `@vercel/blob >= 2.3.0`. Admin playback and downloads proxy securely through `/api/admin/recordings/[id]/stream` and `/api/admin/recordings/[id]/download`.

## Survey System
- One survey per session, submitted after instructions.
- Data stored in `SurveyResponse` and linked to `CodeAssignment`.
- Admin access via `/admin/surveys` and the `/admin/activity` timeline.

## Contact Study Team
- Patient sends a message from `/instructions` using POST `/api/patient/contact`.
- Delivery is via Resend email + Twilio SMS to the configured destinations.
- Admin config page: `/admin/contact` (Contact Study Team).
  - Saves `ContactSettings` (email + phone) to `ContactSettings` record `id = "default-contact"`.

## Chatbot
- API: `/api/chat/rag` (OpenAI chat completions + RAG).
- Default model: `gpt-4o-mini` (`CHAT_MODEL` override via env).
- Embeddings model: `text-embedding-3-small` (`EMBEDDING_MODEL` override via env).
- RAG pipeline:
  - Knowledge sources live in `KnowledgeDocument` and `KnowledgeChunk`.
  - Admin adds sources in `/admin/knowledge`:
    - TEXT: pasted content stored in `contentText`.
    - PDF: uploaded and parsed; text stored in `contentText` (10 MB cap, 500k char cap).
    - URL: stored as reference only (not embedded).
  - Indexing is triggered from `/admin/knowledge` or POST `/api/rag/index`.
    - Chunking: 850 words with 120-word overlap.
    - Retrieval: cosine similarity over stored embeddings, topK = 6.
  - Context window is built from top chunks and passed to the model in the user prompt.
- Logs:
  - All user/assistant turns are stored in `ChatLog` with `page`, `modelName`, `responseLatencyMs`, and `retrievedChunks` metadata.
  - Admin access: `/admin/chatlogs` (exportable), `/admin/activity/chatlogs/[assignmentId]` (per-session view), and `/admin/activity` summary.
- Chat quota alerts:
  - OpenAI quota errors set `StudySettings.chatQuotaExceededAt` and show a warning in admin home.
- Status: chatbot is not extensively tested; expect multiple tuning rounds (prompt, retrieval, and tone).

## Environment Variables
- `POSTGRES_URL` (required)
- `AUTH_SECRET` (required, session signing)
- `OPENAI_API_KEY` (required for chat + embeddings)
- `CHAT_MODEL` (optional, default `gpt-4o-mini`)
- `EMBEDDING_MODEL` (optional, default `text-embedding-3-small`)
- `RESEND_API_KEY` (required for contact email)
- `RESEND_FROM_EMAIL` (required; verified sender for Resend)
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (required for SMS)
- `BLOB_READ_WRITE_TOKEN` (required for Vercel Blob)
- `INIT_ADMIN_EMAIL`, `INIT_ADMIN_PASSWORD` (optional; creates first admin on boot)

## Production Server Setup
1. Fork or request access to `https://github.com/haejun-han-gt/web_tDCS`.
2. Create a Vercel project by importing the GitHub repo.
   - Framework preset: Next.js.
   - Add environment variables during setup (see list above); you can also edit them later in Project Settings.
3. Add database and storage to the Vercel project.
   - Vercel Postgres: set `POSTGRES_URL` automatically.
   - Vercel Blob: set `BLOB_READ_WRITE_TOKEN` automatically.
4. Configure OpenAI:
   - Create an API key, set `OPENAI_API_KEY`.
   - Load credits to test RAG/chat behavior.
5. Configure Twilio:
   - Create a Twilio account and provision a number.
   - Follow Twilio SMS quickstart: `https://www.twilio.com/docs/sms/send-messages`.
   - Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`.
6. Configure Resend:
   - Create a Resend account and verified sender.
   - Docs: `https://resend.com/docs/send-with-api`.
   - Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL`.
   - Note: only the Resend testing email has been used so far due to Gmail verification issues.
7. Load RAG knowledge materials:
   - Go to `/admin/knowledge`.
   - Add TEXT or PDF sources (PDF parsing is required for embeddings).
   - Click "Index" on a document or "Re-index all" to build embeddings.

## Local Development
```bash
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

## Next Steps
- Implement the client-requested recording features: show a floating preview that remains on-screen, and investigate real-time clinician join (Zoom-like) for emergencies if feasible.
- Add admin-initiated SMS messaging to patients before sessions (requested by study team).
- Expand chatbot testing: prompt tuning, safety checks, retrieval relevance, and tone adjustments.
- Verify Twilio production SMS and Resend verified sender (current tests only cover a virtual number + Resend testing sender).
