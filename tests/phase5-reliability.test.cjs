/* eslint-disable @typescript-eslint/no-require-imports -- Node's CommonJS test harness. */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { NextRequest } = require("next/server");
const bcrypt = require("bcryptjs");
const { load } = require("./load-ts.cjs");

test("health authenticates before probing and reports only dependency statuses", async (t) => {
  const previousEnv = process.env;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body).to, ["delivered@resend.dev"]);
    assert.ok(options.headers["Idempotency-Key"]);
    return Response.json({ id: "synthetic-send" });
  });
  process.env = {
    ...previousEnv, CRON_SECRET: "fake-health-key", RESEND_API_KEY: "fake-api-key",
    RESEND_FROM_EMAIL: "fake@example.invalid",
  };
  let databaseCalls = 0;
  let blobCalls = 0;
  let databaseFails = false;
  const { POST } = load("src/app/api/health/route.ts", {
    "src/lib/db.ts": { prisma: { $queryRaw: async () => {
      databaseCalls++;
      if (databaseFails) throw new Error("internal database details");
    } } },
    "@vercel/blob": { list: async (options) => {
      blobCalls++;
      assert.equal(options.prefix, "_health/");
      assert.equal(options.limit, 1);
    } },
  });
  const request = (authorization) => new Request("http://localhost/api/health", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
  try {
    assert.equal((await POST(request())).status, 401);
    assert.equal((await POST(request("Bearer invalid"))).status, 401);
    assert.equal(databaseCalls + blobCalls + globalThis.fetch.mock.callCount(), 0);
    const healthy = await POST(request("Bearer fake-health-key"));
    assert.equal(healthy.status, 200);
    assert.match(healthy.headers.get("cache-control"), /no-store/);
    assert.deepEqual(await healthy.json(), { ok: true, checks: { database: "ok", blob: "ok", email: "ok" } });
    databaseFails = true;
    delete process.env.RESEND_API_KEY;
    const degraded = await POST(request("Bearer fake-health-key"));
    assert.equal(degraded.status, 503);
    assert.deepEqual(await degraded.json(), { ok: false, checks: { database: "unavailable", blob: "ok", email: "unavailable" } });
  } finally {
    process.env = previousEnv;
  }
});

function fakeStudy() {
  const patient = {
    id: "fake-patient", patientId: "SL01", dob: new Date("1990-01-01T00:00:00Z"),
    status: "ACTIVE", pinHash: bcrypt.hashSync("1234", 4),
  };
  const code = { id: "fake-code", code: "900001", status: "AVAILABLE" };
  const activity = [];
  const consents = [];
  let assignment;
  let survey;
  let attempts = [];
  let transaction = Promise.resolve();

  // Serialize transactions to model the per-patient advisory lock at the DB boundary.
  const db = {
    $executeRaw: async () => {},
    $transaction(callback) {
      const next = transaction.then(() => callback(db));
      transaction = next.catch(() => {});
      return next;
    },
    studySettings: { findFirst: async () => ({ timezone: "America/Phoenix", assignmentMode: "SEQUENTIAL" }) },
    patient: {
      findMany: async ({ where }) => where.patientId.equals.toUpperCase() === patient.patientId ? [patient] : [],
      update: async () => patient,
    },
    loginAttempt: {
      deleteMany: async () => {},
      count: async ({ where }) => attempts.filter((attempt) => attempt.key === where.key && !attempt.success).length,
      createMany: async ({ data }) => { attempts = attempts.concat(data); },
    },
    codeAssignment: {
      findFirst: async ({ where }) => assignment && (!where.id || where.id === assignment.id) &&
        where.patientId === assignment.patientId ? assignment : null,
      findUnique: async ({ where }) => where.id === assignment?.id ? assignment : null,
      create: async ({ data }) => {
        assert.equal(assignment, undefined, "only one assignment may be created");
        assignment = { ...data, id: "fake-assignment", code, consents, status: "ACTIVE", instructionStep: 0 };
        return assignment;
      },
      update: async ({ data }) => Object.assign(assignment, data),
    },
    stimulationCode: {
      findMany: async () => code.status === "AVAILABLE" ? [code] : [],
      updateMany: async ({ where, data }) => {
        if (code.status !== where.status) return { count: 0 };
        Object.assign(code, data);
        return { count: 1 };
      },
      update: async ({ data }) => Object.assign(code, data),
    },
    consentRecord: { create: async ({ data }) => consents.push(data) },
    preTreatmentSurvey: { create: async ({ data }) => { assignment.preTreatmentSurvey = data; } },
    surveyResponse: {
      findFirst: async () => survey,
      create: async ({ data }) => { survey = { ...data, id: "fake-survey" }; return survey; },
    },
    alertSettings: { findUnique: async () => null },
    patientActivity: { create: async ({ data }) => activity.push(data.type) },
  };
  return { db, activity, code, assignment: () => assignment, survey: () => survey };
}

test("concurrent code requests reuse an assignment and consume only one code", async () => {
  const study = fakeStudy();
  const { ensureTodayCodeForPatient } = load("src/lib/patientCode.ts", { "src/lib/db.ts": { prisma: study.db } });
  const [first, second] = await Promise.all([
    ensureTodayCodeForPatient("fake-patient"),
    ensureTodayCodeForPatient("fake-patient"),
  ]);
  assert.equal(first.id, second.id);
  assert.equal(study.code.status, "ASSIGNED");
  assert.deepEqual(study.activity, ["CODE_ASSIGNED"]);
});

test("patient HTTP flow: login, consent, camera choice, KSS, instructions, survey and sign-out", async () => {
  const study = fakeStudy();
  const overrides = { "src/lib/db.ts": { prisma: study.db }, "src/lib/alert-delivery.ts": {
    processSurveyAlerts: () => assert.fail("No alert should be emitted in this flow"),
  } };
  const previousSecret = process.env.AUTH_SECRET;
  const previousVercelEnv = process.env.VERCEL_ENV;
  process.env.AUTH_SECRET = "fake-scna-phase-five-flow-signing-key";
  process.env.VERCEL_ENV = "preview";
  let cookie = "";
  async function call(route, body) {
    const path = `/api/patient/${route}`;
    const method = body === undefined ? "GET" : "POST";
    const handler = load(`src/app${path}/route.ts`, overrides)[method];
    return handler(new NextRequest(`http://localhost${path}`, {
      method,
      headers: { cookie, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }));
  }
  async function resumesAt(path) {
    const response = await call("session");
    assert.equal(response.status, 200);
    assert.equal((await response.json()).resumePath, path);
  }
  try {
    assert.equal((await call("session")).status, 401);
    const login = await call("login", { patientId: " sl01 ", dob: "1990-01-01", pin: "1234" });
    assert.equal(login.status, 200);
    const session = login.cookies.get("patient_session");
    assert.equal(session.httpOnly, true);
    cookie = `patient_session=${session.value}`;
    await resumesAt("/consent");
    assert.equal((await call("consent", { kind: "VIDEO", choice: false })).status, 409);
    assert.equal((await call("consent", { kind: "STUDY", choice: true })).status, 200);
    await resumesAt("/video-recording-start");
    assert.equal((await call("consent", { kind: "VIDEO", choice: false })).status, 200);
    await resumesAt("/before-treatment-survey");
    assert.equal((await call("session", { event: "INSTRUCTIONS" })).status, 409);
    assert.equal((await call("pre-treatment-survey", {})).status, 400);
    assert.equal((await call("pre-treatment-survey", { kssScore: 9 })).status, 200);
    assert.equal(study.assignment().preTreatmentSurvey.kssScore, 9);
    await resumesAt("/instructions");
    assert.equal((await call("session", { event: "INSTRUCTIONS" })).status, 200);
    for (let step = 1; step <= 10; step++) {
      assert.equal((await call("session", { event: "STEP", step })).status, 200);
    }
    assert.ok(study.assignment().sessionStartedAt <= study.assignment().stimulationStartedAt);
    assert.equal((await call("session", { event: "FINISH" })).status, 200);
    await resumesAt("/survey");
    const scores = { painScore: 40, itchingScore: 0, headacheScore: 0, fatigueScore: 0, dizzinessScore: 0 };
    assert.equal((await call("survey", scores)).status, 400);
    assert.equal(study.assignment().status, "ACTIVE");
    const complete = await call("survey", { ...scores, burningScore: 0 });
    assert.equal(complete.status, 200);
    assert.equal(complete.cookies.get("patient_session").maxAge, 0);
    assert.equal(study.survey().burningScore, 0);
    assert.equal(study.survey().alertDispatchPending, false);
    assert.equal(study.assignment().status, "REDEEMED");
    assert.equal(study.code.status, "USED");
    assert.equal((await call("session")).status, 401, "replaying the old cookie must fail");
    assert.deepEqual(study.activity, ["CODE_ASSIGNED", "LOGIN", "CONSENT_GIVEN", "CONSENT_GIVEN", "SESSION_COMPLETE"]);
    const repeatLogin = await call("login", { patientId: "SL01", dob: "1990-01-01", pin: "1234" });
    assert.equal(repeatLogin.status, 200);
    assert.equal((await repeatLogin.json()).status, "signed-in");
    const token = repeatLogin.cookies.get("patient_session").value;
    const { verifyPatientSessionToken } = load("src/lib/auth.ts");
    assert.equal(verifyPatientSessionToken(token).codeAssignmentId, null);
    cookie = `patient_session=${token}`;
    assert.equal((await call("session", { event: "INSTRUCTIONS" })).status, 403);
    assert.equal((await call("survey", { ...scores, burningScore: 0 })).status, 403);
    assert.equal(study.activity.filter((event) => event === "CODE_ASSIGNED").length, 1);
  } finally {
    if (previousSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = previousSecret;
    if (previousVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previousVercelEnv;
  }
});
