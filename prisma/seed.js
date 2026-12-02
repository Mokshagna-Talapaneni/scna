/* eslint-disable @typescript-eslint/no-require-imports */
/* Minimal local seed: admin + patient + codes + settings */
const { PrismaClient, AssignmentMode, CodeStatus, PatientStatus } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  const patientPin = process.env.SEED_PATIENT_PIN || "1234";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "adminpass";
  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@example.com";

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
        assignmentMode: AssignmentMode.SEQUENTIAL,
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
    update: { passwordHash, name: "Admin" },
    create: {
      email: adminEmail,
      name: "Admin",
      passwordHash,
    },
  });

  console.log("Seed complete.");
  console.log(`Patient login -> ID: ${patient.patientId}, DOB: 1990-01-01, PIN: ${patientPin}`);
  console.log(`Admin login -> email: ${adminEmail}, password: ${adminPassword}`);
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
