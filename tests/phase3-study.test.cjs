/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { NextRequest } = require('next/server');
const { load } = require('./load-ts.cjs');
const validation = load('src/lib/survey-validation.ts');
const rules = load('src/lib/alert-rules.ts');
const raw = { painScore: '100', itchingScore: '0', headacheScore: '0', fatigueScore: '0', dizzinessScore: '0', burningScore: '0' };
const answers = validation.validatePostSurvey(raw);
const session = { patientRecordId: 'fake-patient', patientId: 'FAKE-003', codeAssignmentId: 'fake-session' };
test('KSS accepts exactly whole numbers 1–9, including the boundary values', () => {
  for (let i = 1; i <= 9; i++) assert.equal(validation.validateKss({ kssScore: i }), i);
  for (const kssScore of [undefined, null, '', ' ', 0, 10, -1, 1.5, true, '2oops', [], {}]) assert.throws(() => validation.validateKss({ kssScore }));
});
test('six after-treatment answers are mandatory; missing burning is not zero', () => {
  for (const key of Object.keys(raw)) { const missing = { ...raw }; delete missing[key]; assert.throws(() => validation.validatePostSurvey(missing)); }
  assert.equal(validation.validatePostSurvey(raw).burningScore, 0);
});
test('each side effect including completed optional effects triggers at 7, never 6', () => {
  for (const key of ['itchingScore', 'headacheScore', 'fatigueScore', 'dizzinessScore', 'burningScore']) {
    assert.equal(rules.alertCandidates({ ...answers, [key]: 6 }, 7).length, 0);
    assert.equal(rules.alertCandidates({ ...answers, [key]: 7 }, 7).length, 1);
    assert.equal(rules.alertCandidates({ ...answers, [key]: 10 }, 7).length, 1);
  }
  for (let i = 1; i <= 3; i++) assert.equal(rules.alertCandidates({ ...answers, [`otherEffect${i}Label`]: 'Fake description', [`otherEffect${i}Score`]: 7 }, 7).length, 1);
  assert.deepEqual(rules.alertCandidates({ ...answers, kssScore: 9, painScore: 100 }, 7), []);
});
test('alert email includes only patient ID, canonical item, score and study-local time', () => {
  const text = rules.alertEmailText({ patientIdentifier: 'FAKE-003', item: 'Other effect 1', score: 7, occurredAt: new Date('2026-12-02T06:00:00Z'), timezone: 'America/Phoenix', name: 'Fake Name', dob: '1900-01-01' });
  assert.equal(text.split('\n').length, 4); assert.match(text, /12\/01\/2026/); assert.doesNotMatch(text, /Fake Name|1900/);
});
test('alert defaults and settings are validated without accepting forged recipients/thresholds', () => {
  assert.equal(rules.DEFAULT_ALERT_SETTINGS.threshold, 7);
  assert.deepEqual(rules.DEFAULT_ALERT_SETTINGS.recipients, ['clee33@arizona.edu', 'mokshatalapaneni@arizona.edu']);
  assert.throws(() => rules.validateAlertSettings({ threshold: 7, recipients: [] }));
  assert.throws(() => rules.validateAlertSettings({ threshold: 11, recipients: ['fake@example.test'] }));
  assert.throws(() => rules.validateAlertSettings({ threshold: 7, recipients: ['bad\n@example.test'] }));
});
test('before survey is one per session; retry succeeds without another insert or any messaging', async () => {
  let saved = null; let inserts = 0;
  const assignment = { id: 'fake-session', status: 'ACTIVE', consents: [{ kind: 'STUDY', choice: true }, { kind: 'VIDEO', choice: false }] };
  const route = load('src/app/api/patient/pre-treatment-survey/route.ts', {
    'src/lib/patient-access.ts': { requirePatient: async () => ({ session }), patientError: (e) => Response.json({ error: e.message }, { status: e.status || 500 }), PatientAccessError: class extends Error { constructor(status, msg) { super(msg); this.status = status; } } },
    'src/lib/patientCode.ts': { lockPatient: async () => {} },
    'src/lib/db.ts': { prisma: { $transaction: async (fn) => fn({ codeAssignment: { findFirst: async () => ({ ...assignment, preTreatmentSurvey: saved }) },
      preTreatmentSurvey: { create: async ({ data }) => { saved = data; inserts++; } },
    }) } },
  });
  const req = (score) => new NextRequest('https://example.test/api/patient/pre-treatment-survey', { method: 'POST', body: JSON.stringify({ kssScore: score }) });
  assert.equal((await route.POST(req(9))).status, 200); assert.equal((await route.POST(req(9))).status, 200);
  assert.equal((await route.POST(req(8))).status, 409); assert.equal(inserts, 1); assert.equal(saved.patientId, 'fake-patient');
});
function adminModules(role, db = {}) {
  const payload = { adminRecordId: 'fake-admin', email: 'fake@example.test', role, iat: Math.floor(Date.now() / 1000) - 1, exp: Math.floor(Date.now() / 1000) + 300 };
  return {
    'src/lib/auth.ts': { getAdminSessionFromCookies: () => payload, getAdminSession: async () => payload },
    'src/lib/db.ts': { prisma: { adminUser: { findUnique: async () => ({ id: 'fake-admin', email: payload.email, role }) }, auditLog: { create: async () => {} }, ...db } },
    'src/lib/patientCode.ts': { getStudyTimezone: async () => 'America/Phoenix' },
  };
}
test('SUB_ADMIN cannot change alert settings or retry email delivery', async () => {
  for (const [file, method] of [['alert-settings', 'PUT'], ['alerts/process', 'POST']]) {
    const route = load(`src/app/api/admin/${file}/route.ts`, adminModules('SUB_ADMIN'));
    const response = await route[method](new NextRequest(`https://example.test/api/admin/${file}`, { method }), {});
    assert.equal(response.status, 403);
  }
});
test('SUB_ADMIN may acknowledge and resolve; forged actor and timestamps are ignored', async () => {
  let status = 'NEW'; const updates = [];
  const route = load('src/app/api/admin/alerts/[id]/route.ts', adminModules('SUB_ADMIN', {
    adverseEventAlert: { updateMany: async ({ where, data }) => { if (where.status !== status) return { count: 0 }; updates.push(data); status = data.status; return { count: 1 }; } },
  }));
  const change = (next) => route.PATCH(new NextRequest('https://example.test/api/admin/alerts/fake', { method: 'PATCH', body: JSON.stringify({ status: next, notes: 'Fake note', acknowledgedBy: 'forged', resolvedBy: 'forged' }) }), { params: Promise.resolve({ id: 'fake' }) });
  assert.equal((await change('RESOLVED')).status, 409);
  assert.equal((await change('ACKNOWLEDGED')).status, 200); assert.equal(updates[0].acknowledgedBy, 'fake-admin');
  assert.equal((await change('RESOLVED')).status, 200); assert.equal(updates[1].resolvedBy, 'fake-admin');
  assert.equal((await change('RESOLVED')).status, 409);
});
test('email failure leaves a FAILED alert; no patient submission dependency', async () => {
  let data;
  const oldKey = process.env.RESEND_API_KEY; delete process.env.RESEND_API_KEY;
  try {
    const { deliverAlert } = load('src/lib/alert-delivery.ts', { 'src/lib/patientCode.ts': {}, 'src/lib/db.ts': { prisma: {
      adverseEventAlert: { updateMany: async (args) => { data = args.data; return { count: 1 }; }, findUnique: async () => ({ id: 'fake-alert' }) },
    } } });
    await deliverAlert('fake-alert'); assert.equal(data.deliveryStatus, 'FAILED'); assert.match(data.deliveryError, /Retry/);
  } finally { if (oldKey !== undefined) process.env.RESEND_API_KEY = oldKey; }
});
test('survey succeeds and clears cookie even if alert scheduling fails', async () => {
  const { NextResponse } = require('next/server');
  const route = load('src/app/api/patient/survey/route.ts', {
    'next/server': { NextResponse, after: () => { throw Error('fake unavailable scheduler'); } },
    'src/lib/patient-access.ts': { requirePatient: async () => ({ session }), patientError: () => Response.json({}, { status: 500 }) },
    'src/lib/complete-session.ts': { completeSession: async () => ({ created: true, survey: { id: 'fake-survey', alertDispatchPending: true } }) },
    'src/lib/alert-delivery.ts': { processSurveyAlerts: async () => { throw Error('must run after response'); } },
  });
  const response = await route.POST(new NextRequest('https://example.test/api/patient/survey', { method: 'POST', body: JSON.stringify(raw) }));
  assert.equal(response.status, 200); assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
});
test('survey pages contain no predefined answers or pain placeholder and preserve exact KSS labels', () => {
  const post = fs.readFileSync('src/app/survey/page.tsx', 'utf8');
  const pre = fs.readFileSync('src/app/before-treatment-survey/page.tsx', 'utf8');
  assert.doesNotMatch(post, /defaultValues|defaultChecked|placeholder=/);
  assert.doesNotMatch(pre, /defaultChecked|useState<string>\(['"0-9]/);
  assert.match(pre, /Please select the number that best describes your level of sleepiness right now \(during the past 5–10 minutes\)\./);
  assert.match(pre, /Very sleepy, great effort to keep awake, fighting sleep/);
  assert.match(post, /What is your average knee pain over the past 24 hours \(0-100; 0 = no pain, 100 = worst pain imaginable\)\?/);
});

test('an alert record failure leaves the durable survey task pending', async () => {
  let pending = true;
  const { processSurveyAlerts } = load('src/lib/alert-delivery.ts', {
    'src/lib/patientCode.ts': { lockPatient: async () => {} },
    'src/lib/db.ts': { prisma: {
      surveyResponse: { findUnique: async () => ({ id: 'fake-survey', patientId: 'fake-patient', codeAssignmentId: 'fake-session', alertDispatchPending: pending, createdAt: new Date(),
        alertPayload: { items: [{ item: 'Itching', score: 7 }], recipients: ['fake@example.test'], threshold: 7, timezone: 'America/Phoenix', patientIdentifier: 'FAKE-003' } }) },
      $transaction: async (fn) => fn({ adverseEventAlert: { createMany: async () => { throw Error('fake alert storage failure'); } }, surveyResponse: { update: async () => { pending = false; } } }),
    } },
  });
  await assert.rejects(processSurveyAlerts('fake-survey')); assert.equal(pending, true);
});
test('delivery uses a stable HTTP idempotency key and records one ALERT_SENT activity', async () => {
  const savedFetch = global.fetch, key = process.env.RESEND_API_KEY, sender = process.env.RESEND_FROM_EMAIL;
  process.env.RESEND_API_KEY = 'fake-test-key'; process.env.RESEND_FROM_EMAIL = 'fake-sender@example.test';
  let status = 'PENDING', activity = 0, requests = 0;
  global.fetch = async (url, options) => {
    requests++; assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(options.headers['Idempotency-Key'], 'adverse-alert/fake-alert');
    const body = JSON.parse(options.body); assert.deepEqual(body.to, ['fake-recipient@example.test']);
    assert.equal(body.text.split('\n').length, 4);
    return Response.json({ id: 'fake-provider-message' });
  };
  try {
    const alertModel = {
      updateMany: async ({ data }) => {
        if (data.deliveryStatus === 'SENDING' && status !== 'PENDING') return { count: 0 };
        status = data.deliveryStatus; return { count: 1 };
      },
      findUnique: async () => ({ id: 'fake-alert', patientId: 'fake-patient', patientIdentifier: 'FAKE-003', item: 'Itching', score: 7, occurredAt: new Date('2026-12-02T06:00:00Z'), timezone: 'America/Phoenix', recipients: ['fake-recipient@example.test'] }),
    };
    const { deliverAlert } = load('src/lib/alert-delivery.ts', { 'src/lib/patientCode.ts': {}, 'src/lib/db.ts': { prisma: {
      adverseEventAlert: alertModel, $transaction: async (fn) => fn({ adverseEventAlert: alertModel, patientActivity: { create: async ({ data }) => { assert.equal(data.type, 'ALERT_SENT'); activity++; } } }),
    } } });
    await deliverAlert('fake-alert'); await deliverAlert('fake-alert');
    assert.equal(status, 'SENT'); assert.equal(requests, 1); assert.equal(activity, 1);
  } finally {
    global.fetch = savedFetch;
    if (key === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = key;
    if (sender === undefined) delete process.env.RESEND_FROM_EMAIL; else process.env.RESEND_FROM_EMAIL = sender;
  }
});
