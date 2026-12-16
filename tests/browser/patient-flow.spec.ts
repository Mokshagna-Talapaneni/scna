import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";

test("patient and admin links switch portals; a patient can complete a session", async ({ page }) => {
  const prisma = new PrismaClient();
  const patientId = `E2E-${randomUUID()}`;
  const pin = "1234";
  const password = "synthetic-e2e-admin-password";
  const patient = await prisma.patient.create({
    data: {
      patientId, dob: new Date("1990-01-01T00:00:00Z"), pinHash: await bcrypt.hash(pin, 4),
    },
  });
  const admin = await prisma.adminUser.create({
    data: { email: `${patientId.toLowerCase()}@example.invalid`, passwordHash: await bcrypt.hash(password, 4), role: "ADMIN" },
  });
  async function signInPatient(id = patientId) {
    await page.getByLabel("Patient ID").fill(id);
    await page.getByLabel("Month").selectOption("01");
    await page.getByLabel("Day").selectOption("01");
    await page.getByLabel("Year").selectOption("1990");
    await page.getByLabel(/PIN/).fill(pin);
    await page.locator('button[type="submit"]').click();
  }
  try {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    const portal = page.getByRole("navigation", { name: "Choose a portal" });
    await expect(portal.getByRole("link", { name: "Patient Login", exact: true })).toBeInViewport();
    await page.getByRole("link", { name: "Admin", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(password);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/admin$/);
    for (const width of [390, 820, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(portal.getByRole("link", { name: "Admin Home", exact: true })).toBeInViewport({ ratio: 1 });
      await expect(portal.getByRole("link", { name: "Patient Login", exact: true })).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("button", { name: "Log out", exact: true })).toBeInViewport({ ratio: 1 });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await portal.getByRole("link", { name: "Patient Login", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await signInPatient(patientId.toLowerCase());
    await expect(page).toHaveURL(/\/patient$/);
    await expect(page.getByText("No session code is available right now. Please contact the study team.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Contact Study Team" })).toBeVisible();
    await page.goto("/video-recording-start");
    await expect(page).toHaveURL(/\/patient$/);
    await prisma.stimulationCode.create({ data: { patientId: patient.id, code: "900001" } });
    await page.getByRole("link", { name: "Back to Patient Login" }).click();
    await signInPatient();

    await expect(page).toHaveURL(/\/consent$/);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "I Agree and Continue" }).click();
    await expect(page).toHaveURL(/\/video-recording-start$/);
    await page.getByRole("button", { name: "No", exact: true }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await expect(page).toHaveURL(/\/before-treatment-survey$/);
    await expect(page.locator('input[type="radio"]:checked')).toHaveCount(0);
    const beforeContinue = page.getByRole("button", { name: "Continue", exact: true });
    await expect(beforeContinue).toBeDisabled();
    await page.locator('input[name="kssScore"][value="9"]').check();
    await beforeContinue.click();
    await expect(page).toHaveURL(/\/instructions$/);
    await expect(page.getByText("Step 1 of 11", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Skip to .*Start Stimulation/ }).click();
    await expect(page.getByText("Step 10 of 11", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Step 10 of 11", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Go to Survey", exact: true }).click();

    await expect(page).toHaveURL(/\/survey$/);
    await expect(page.locator('input[type="radio"]:checked')).toHaveCount(0);
    await expect(page.locator("#painScore")).toHaveValue("");
    const submit = page.getByRole("button", { name: "Submit Survey" });
    await expect(submit).toBeDisabled();
    await page.locator("#painScore").fill("40");
    for (const name of ["itchingScore", "headacheScore", "fatigueScore", "dizzinessScore", "burningScore"]) {
      await page.locator(`input[name="${name}"][value="0"]`).check();
    }
    await submit.click();
    await expect(page).toHaveURL(/\/exit$/);
    await expect(page.getByRole("heading", { name: "Session Complete" })).toBeVisible();
    await page.goto("/survey");
    await expect(page).toHaveURL(/\/login$/);
    await signInPatient();
    await expect(page).toHaveURL(/\/patient$/);
    await expect(page.getByText("You have already completed today's session. Thank you!")).toBeVisible();
    await page.goto("/survey");
    await expect(page).toHaveURL(/\/patient$/);
  } finally {
    const where = { patientId: patient.id };
    try {
      await prisma.$transaction([
        prisma.loginAttempt.deleteMany({ where: { key: `id:${patientId.toUpperCase()}` } }),
        prisma.loginAttempt.deleteMany({ where: { key: `admin:email:${admin.email}` } }),
        prisma.auditLog.deleteMany({ where: { actor: admin.id } }),
        prisma.adminUser.delete({ where: { id: admin.id } }),
        prisma.patientActivity.deleteMany({ where }),
        prisma.surveyResponse.deleteMany({ where }),
        prisma.preTreatmentSurvey.deleteMany({ where }),
        prisma.consentRecord.deleteMany({ where }),
        prisma.codeAssignment.deleteMany({ where }),
        prisma.stimulationCode.deleteMany({ where }),
        prisma.patient.delete({ where: { id: patient.id } }),
      ]);
    } finally {
      await prisma.$disconnect();
    }
  }
});
