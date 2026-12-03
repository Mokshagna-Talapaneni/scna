/* eslint-disable @typescript-eslint/no-require-imports */
/* Minimal local seed: admin + patient + codes + settings */
if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
  throw new Error("Seeding is disabled in production.");
}
if (!process.env.SEED_ADMIN_EMAIL || !process.env.SEED_ADMIN_PASSWORD || !process.env.SEED_PATIENT_PIN) {
  throw new Error("Explicit local seed credentials are required. Never use participant data.");
}
if (!/^[0-9]{4}$/.test(process.env.SEED_PATIENT_PIN) || process.env.SEED_ADMIN_PASSWORD.length < 12) {
  throw new Error("Use a four-digit fake patient PIN and an admin password of at least 12 characters.");
}
const { PrismaClient, AssignmentMode, CodeStatus, PatientStatus } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  const patientPin = process.env.SEED_PATIENT_PIN;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminEmail = process.env.SEED_ADMIN_EMAIL.trim().toLowerCase();

  const [studySettings] = await prisma.$transaction([
    prisma.studySettings.upsert({
      where: { id: "default-settings" },
      update: {},
      create: {
        id: "default-settings",
        assignmentMode: AssignmentMode.SEQUENTIAL,
        timezone: "America/Phoenix",
        lowCodeThreshold: 3,
        inactiveDaysThreshold: 7,
      },
    }),
    prisma.contactSettings.upsert({
      where: { id: "default-contact" },
      update: {},
      create: {
        id: "default-contact",
        studyEmail: "studyteam@example.com",
        studyPhone: "+15555550123",
      },
    }),
  ]);

  const pinHash = await bcrypt.hash(patientPin, 10);
  const patient = await prisma.patient.upsert({
    where: { patientId: "patient001" },
    update: { pinHash, status: PatientStatus.ACTIVE },
    create: {
      patientId: "patient001",
      firstName: "Sample",
      lastName: "Patient",
      dob: new Date("1990-01-01"),
      pinHash,
      status: PatientStatus.ACTIVE,
    },
  });

  const codeCount = await prisma.stimulationCode.count({ where: { patientId: patient.id } });
  if (codeCount === 0) {
    const codes = Array.from({ length: 15 }).map((_, idx) => ({
      code: `90000${idx}`,
      label: `Code ${idx + 1}`,
      status: CodeStatus.AVAILABLE,
      sequenceOrder: idx + 1,
      patientId: patient.id,
    }));
    await prisma.stimulationCode.createMany({ data: codes });
  }

  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await prisma.adminUser.upsert({
    where: { email: adminEmail },
    update: { passwordHash, name: "Admin", role: "ADMIN" },
    create: {
      email: adminEmail,
      role: "ADMIN",
      name: "Admin",
      passwordHash,
    },
  });

  console.log("Seed complete.");
  console.log(`Patient login -> ID: ${patient.patientId}, PIN: ${patientPin}`);
  console.log(`Timezone -> ${studySettings.timezone}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
