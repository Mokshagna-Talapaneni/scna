/* eslint-disable @typescript-eslint/no-require-imports */
// Explicit provisioning command; never invoked by a public login request.
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const prisma = new PrismaClient();
async function main() {
  const email = process.env.INIT_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.INIT_ADMIN_PASSWORD;
  if (!email || !password || password.length < 12 || Buffer.byteLength(password) > 72) {
    throw new Error("Explicit INIT_ADMIN_EMAIL and a 12-character minimum password (maximum 72 UTF-8 bytes) are required.");
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.adminUser.create({ data: { email, passwordHash, role: "ADMIN" } });
  console.log("Admin account created. No credentials are printed.");
}
main().catch(() => { console.error("Admin provisioning failed. Check configuration and account uniqueness."); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
