import { withAdmin } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";

async function ensureAdmin(req: NextRequest) {
  const session = getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) throw new Error("unauthorized");
}

async function handleGET(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const admins = await prisma.adminUser.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, role: true, name: true, createdAt: true, updatedAt: true },
    });
    return NextResponse.json({ admins });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("GET /api/admin/admins error", err);
    return NextResponse.json({ error: "Unable to fetch admins." }, { status: 500 });
  }
}

async function handlePOST(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }

    const role = body.role ?? "SUB_ADMIN";
    if (!["ADMIN", "SUB_ADMIN"].includes(role) || password.length < 12 || password.length > 72) {
      return NextResponse.json({ error: "Select a valid role and a password of 12–72 characters." }, { status: 400 });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const admin = await prisma.adminUser.create({
      data: { email, passwordHash, name, role },
      select: { id: true, email: true, role: true, name: true, createdAt: true },
    });

    return NextResponse.json({ admin });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg?.includes("Unique constraint") || msg?.includes("unique")) {
      return NextResponse.json({ error: "Email already exists." }, { status: 409 });
    }
    console.error("POST /api/admin/admins error", err);
    return NextResponse.json({ error: "Unable to create admin." }, { status: 500 });
  }
}

export const GET = withAdmin(["ADMIN"], "VIEW", handleGET);

export const POST = withAdmin(["ADMIN"], "EDIT", handlePOST);
