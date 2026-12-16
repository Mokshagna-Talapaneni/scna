# Phase 5 — Reliability and portal navigation

Branch: `phase-5-reliability`. No Prisma schema changes or new migration.

## Changes

- [PortalLinks](../src/components/PortalLinks.tsx), [AppFrame](../src/components/AppFrame.tsx), [AdminLogoutBar](../src/components/AdminLogoutBar.tsx), and [global CSS](../src/app/globals.css): Patient Login and Admin at the top of both sign-in pages; Patient Login and Admin Home in the signed-in workspace. The home page still defaults to Patient Login. Switching neither impersonates a patient nor changes the existing admin session.
- [Health route](../src/app/api/health/route.ts): authenticated, bounded probes of PostgreSQL, Blob list access, and Resend API acceptance.
- [Node tests](../tests/phase5-reliability.test.cjs): concurrent assignment, health permissions and degradation, and a full patient HTTP-handler flow. The existing suites cover KSS 1–9, required answers, and ADMIN/SUB_ADMIN/anonymous route permissions.
- [Browser test](../tests/browser/patient-flow.spec.ts) and [Playwright configuration](../playwright.config.ts): mobile viewport, local PostgreSQL, fake accounts, and real browser navigation from sign-in to completion. Camera consent is declined on this path; no video is uploaded.
- [Package scripts](../package.json), [lockfile](../package-lock.json), and [ignore rules](../.gitignore): test runner commands, pinned Playwright dependency, and ignored browser outputs.
- [README](../README.md) and this handoff: how to run checks and operate the health route.

Review the tracked diff with `git diff fix-participant-layout-date-filters`; the new files above can be read in full before staging them.

## Patient sign-in without an active treatment session

The [login handler](../src/app/api/patient/login/route.ts) and [login form](../src/app/login/page.tsx)
now send active patients to a [signed-in status page](../src/app/patient/page.tsx) when there is no
code or today's session is already complete. [Session claims](../src/lib/session.ts) and
[access checks](../src/lib/patient-access.ts) distinguish account sign-in from treatment access.
[Survey completion](../src/lib/complete-session.ts) still requires an assignment.
[Study contact](../src/app/api/patient/contact/route.ts) is available to signed-in active
patients without an assignment. The [chat widget](../src/components/ChatWidget.tsx) and
[resource dock](../src/components/ResourceDock.tsx) stay hidden on the status page.
No new migration is required.

With fake patients, test both cases: sign in with zero available codes, then add a code and
sign in again; complete that session, then sign in again the same day. In both cases sign-in
succeeds and the status page explains why treatment is unavailable. Direct visits to
treatment pages must return to the status page, and invalid credentials must still fail.

## Automated checks

```sh
npm ci
npm test
npx playwright install chromium
npm run db:up
npm run test:e2e
```

The browser test starts its own Next.js process on port 3105 and applies existing migrations to the dedicated, local `scna_e2e` database on the Compose PostgreSQL instance. It overrides database URLs with local test values, uses synthetic accounts, and does not use any production provider credentials. The test creates unique fixtures and cleans them up.

## Health probe

`POST /api/health` requires `Authorization: Bearer <CRON_SECRET>`. It returns 401 without a valid header, 200 when all checks pass, and 503 with individual check statuses otherwise. The JSON contains only `ok` and the `database`, `blob`, and `email` statuses. The response is not cacheable.

The DB check runs `SELECT 1`; the Blob check lists a synthetic prefix without reading or writing recordings. Email uses [Resend's simulated test address](https://resend.com/changelog/sending-test-emails), so it does not email a participant or study-team address. This verifies provider acceptance, not delivery to study recipients. Identical email probes in the same ten-minute window share an idempotency key. No health-check schedule was added.

## Manual checklist — fake data only

- Open the home page at phone and desktop widths. Confirm it opens Patient Login and the two portal buttons are visible without horizontal scrolling.
- Open Admin from Patient Login, sign in as fake staff, and use Patient Login from the admin header. Check that patient credentials are still required. Return via Admin and check that the independent staff session is still available.
- Run a synthetic session on a phone-width viewport. Agree to study consent, decline camera consent, verify the KSS and post-treatment controls start blank, and refresh during instructions. Check that progress is restored and completion leads to the exit page.
- Call health in a synthetic environment with no authorization, then with the configured bearer header. Check 401 versus 200 or 503, no caching, and no provider details in the response.
