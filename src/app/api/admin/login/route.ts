import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { setAdminSessionCookie } from "@/lib/auth";

type LoginBody = {
  email?: string;
  password?: string;
  setup?: boolean;
  name?: string;
};

async function ensureInitialAdmin() {
  const count = await prisma.adminUser.count();
  if (count > 0) return;
  const email = process.env.INIT_ADMIN_EMAIL;
  const password = process.env.INIT_ADMIN_PASSWORD;
  if (!email || !password) return;
  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.adminUser.create({
    data: {
      email: email.toLowerCase().trim(),
      name: "Initial Admin",
      passwordHash,
    },
  });
}

export async function POST(req: NextRequest) {
  await ensureInitialAdmin();
  const body = (await req.json().catch(() => ({}))) as LoginBody;
  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";
  const setupRequested = Boolean(body.setup);

  if (!process.env.AUTH_SECRET) {
    return NextResponse.json(
      { error: "Server is missing AUTH_SECRET. Please set it and redeploy." },
      { status: 500 }
    );
  }

  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }

  const adminCount = await prisma.adminUser.count();
  if (adminCount === 0 && process.env.NODE_ENV !== "production" && setupRequested) {
    const passwordHash = await bcrypt.hash(password, 10);
    const admin = await prisma.adminUser.create({
      data: {
        email,
        name: body.name ?? "Admin",
        passwordHash,
      },
    });
    const res = NextResponse.json({ ok: true, created: true });
    setAdminSessionCookie(res, {
      adminRecordId: admin.id,
      email: admin.email,
      iat: Date.now(),
    });
    return res;
  }

  const admin = await prisma.adminUser.findUnique({
    where: { email },
  });

  if (!admin) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  const ok = await bcrypt.compare(password, admin.passwordHash);
  if (!ok) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  setAdminSessionCookie(res, {
    adminRecordId: admin.id,
    email: admin.email,
    iat: Date.now(),
  });
  return res;
}
