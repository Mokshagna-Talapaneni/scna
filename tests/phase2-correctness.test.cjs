/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NextRequest } = require('next/server');
const { load } = require('./load-ts.cjs');
const session = { patientRecordId: 'fake-patient', patientId: 'FAKE-002', codeAssignmentId: 'fake-session' };
const answers = { painScore: '0', itchingScore: '0', headacheScore: '1', fatigueScore: '2', dizzinessScore: '3', burningScore: '0' };
const validation = load('src/lib/survey-validation.ts');
test('required answers never default and whole-number validation is strict', () => {
  for (const key of Object.keys(answers)) for (const value of [undefined, null, '', ' ', false, '2x', 1.5]) {
    assert.throws(() => validation.validatePostSurvey({ ...answers, [key]: value }));
  }
  assert.equal(validation.validatePostSurvey(answers).painScore, 0);
});
test('optional effects require both fields and preserve intentional zero', () => {
  assert.throws(() => validation.validatePostSurvey({ ...answers, otherEffect1Label: 'Fake effect' }));
  assert.throws(() => validation.validatePostSurvey({ ...answers, otherEffect1Score: '0' }));
  assert.equal(validation.validatePostSurvey({ ...answers, otherEffect1Label: 'Fake effect', otherEffect1Score: '0' }).otherEffect1Score, 0);
  assert.equal(validation.validatePostSurvey(answers).otherEffect1Score, null);
});
function completionFixture(fail = false) {
  let survey = null; let completes = 0; const events = [];
  const assignment = { id: 'fake-session', patientId: 'fake-patient', status: 'ACTIVE', preTreatmentSurvey: { kssScore: 4 }, codeId: 'fake-code', sessionCompletedAt: null,
    instructionsCompletedAt: new Date(), sessionStartedAt: new Date(), stimulationStartedAt: new Date(), consents: [{ kind: 'STUDY', choice: true }] };
  const tx = {
    alertSettings: { findUnique: async () => null }, studySettings: { findFirst: async () => null },
    $executeRaw: async () => events.push('lock'),
    codeAssignment: { findFirst: async () => assignment, update: async ({ data }) => { events.push('redeem'); Object.assign(assignment, data); } },
    surveyResponse: { findFirst: async () => { events.push('existing'); return survey; }, create: async ({ data }) => { if (fail) throw Error('fake database outage'); survey = { id: 'fake-survey', ...data }; return survey; } },
    stimulationCode: { update: async () => {} }, patientActivity: { create: async () => { completes++; } },
  };
  return { assignment, events, count: () => completes, modules: {
    'src/lib/db.ts': { prisma: { $transaction: async (callback) => callback(tx) } },
    'src/lib/patientCode.ts': { lockPatient: async (tx) => tx.$executeRaw() },
  } };
}
test('survey commit and retry produce one completion; duplicate check precedes redemption', async () => {
  const fixture = completionFixture();
  const { completeSession } = load('src/lib/complete-session.ts', fixture.modules);
  const first = await completeSession(session, validation.validatePostSurvey(answers));
  const retry = await completeSession(session, validation.validatePostSurvey(answers));
  assert.equal(first.created, true); assert.equal(retry.created, false); assert.equal(fixture.count(), 1);
  assert.equal(fixture.assignment.status, 'REDEEMED'); assert.ok(fixture.assignment.sessionCompletedAt instanceof Date);
  assert.deepEqual(fixture.events.slice(0, 3), ['lock', 'existing', 'redeem']);
});
test('a failed survey save cannot redeem its code or record completion', async () => {
  const fixture = completionFixture(true);
  const { completeSession } = load('src/lib/complete-session.ts', fixture.modules);
  await assert.rejects(completeSession(session, validation.validatePostSurvey(answers)));
  assert.equal(fixture.assignment.status, 'ACTIVE'); assert.equal(fixture.count(), 0);
});
test('completed session cannot be used for another patient request', async () => {
  const { patientContext } = load('src/lib/patient-access.ts', { 'src/lib/db.ts': { prisma: { codeAssignment: {
    findFirst: async ({ where }) => { assert.equal(where.id, session.codeAssignmentId); assert.equal(where.patientId, session.patientRecordId); return { status: 'REDEEMED', sessionCompletedAt: new Date() }; },
  } } } });
  await assert.rejects(patientContext(session), (e) => e.status === 401);
});
test('study-day assignment boundary follows Phoenix rather than process timezone', () => {
  const { studyDay } = load('src/lib/patientCode.ts', { 'src/lib/db.ts': { prisma: {} } });
  assert.equal(studyDay('America/Phoenix', new Date('2026-12-02T06:59:59Z')).toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(studyDay('America/Phoenix', new Date('2026-12-02T07:00:00Z')).toISOString(), '2026-12-02T00:00:00.000Z');
});
test('refresh retry with a stale code ID does not consume another code', async () => {
  const assignment = { id: 'fake-session', codeId: 'already-refreshed', status: 'ACTIVE' };
  const { refreshTodayCodeForPatient } = load('src/lib/patientCode.ts', { 'src/lib/db.ts': { prisma: {
    $transaction: async (fn) => fn({ $executeRaw: async () => {}, codeAssignment: { findFirst: async () => assignment } }),
  } } });
  assert.deepEqual(await refreshTodayCodeForPatient('fake-patient', 'fake-session', 'old-code'), assignment);
});
test('survey response clears the HttpOnly patient cookie only after success', async () => {
  const route = load('src/app/api/patient/survey/route.ts', {
    'src/lib/patient-access.ts': { requirePatient: async () => ({ session }), patientError: () => Response.json({}, { status: 500 }) },
    'src/lib/complete-session.ts': { completeSession: async () => ({ created: true, survey: { id: 'fake-survey', alertDispatchPending: false } }) },
  });
  const response = await route.POST(new NextRequest('https://example.test/api/patient/survey', { method: 'POST', body: JSON.stringify(answers) }));
  assert.equal(response.status, 200); assert.match(response.headers.get('set-cookie'), /patient_session=;/); assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
});
test('contact succeeds if either channel works and persists both failures independently', async () => {
  for (const [emailSent, smsSent] of [[true, false], [false, true], [false, false]]) {
    let stored;
    const route = load('src/app/api/patient/contact/route.ts', {
      'src/lib/patient-access.ts': { requirePatientIdentity: async () => session, patientError: () => Response.json({}, { status: 500 }) },
      'src/lib/contact-delivery.ts': { deliverContact: async () => ({ emailSent, smsSent }) },
      'src/lib/db.ts': { prisma: { contactSettings: { findFirst: async () => ({ studyEmail: 'fake@example.test', studyPhone: '+15555550123' }) },
        contactMessage: { create: async () => ({ id: 'fake-message' }), update: async ({ data }) => { stored = data; } } } },
    });
    const response = await route.POST(new NextRequest('https://example.test/api/patient/contact', { method: 'POST', body: JSON.stringify({ message: 'Fake test message' }) }));
    assert.equal(response.status, emailSent || smsSent ? 200 : 502);
    assert.equal(stored.deliveredEmail, emailSent); assert.equal(stored.deliveredSms, smsSent);
    assert.equal(Boolean(stored.emailError), !emailSent); assert.equal(Boolean(stored.smsError), !smsSent);
  }
});
