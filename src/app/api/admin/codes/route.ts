import { withAdmin, ALL_ADMIN_ROLES } from "@/lib/admin-access";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAdminSessionFromCookies, getAdminSessionFromRequestHeaders } from "@/lib/auth";
import { CodeStatus } from "@prisma/client";

async function ensureAdmin(req: NextRequest) {
  const session = getAdminSessionFromCookies(req.cookies) || getAdminSessionFromRequestHeaders(req.headers);
  if (!session) throw new Error("unauthorized");
}

async function handleGET(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const { searchParams } = new URL(req.url);
    const patientId = searchParams.get("patientId");

    if (patientId) {
      const [codes, patient] = await Promise.all([
        prisma.stimulationCode.findMany({
          where: { patientId },
          orderBy: [{ sequenceOrder: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            code: true,
            label: true,
            status: true,
            sequenceOrder: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        prisma.patient.findUnique({
          where: { id: patientId },
          select: {
            id: true,
            patientId: true,
            firstName: true,
            lastName: true,
            dob: true,
            status: true,
          },
        }),
      ]);

      const counts = {
        available: codes.filter((c) => c.status === CodeStatus.AVAILABLE).length,
        assigned: codes.filter((c) => c.status === CodeStatus.ASSIGNED).length,
        used: codes.filter((c) => c.status === CodeStatus.USED).length,
        inactive: codes.filter((c) => c.status === CodeStatus.INACTIVE).length,
        total: codes.length,
      };

      return NextResponse.json({ codes, patient, counts });
    }

    const patients = await prisma.patient.findMany({
      select: {
        id: true,
        patientId: true,
        firstName: true,
        lastName: true,
        dob: true,
        status: true,
        codes: {
          select: { status: true },
        },
      },
      orderBy: { patientId: "asc" },
    });

    const summary = patients.map((p) => {
      const counts = {
        available: 0,
        assigned: 0,
        used: 0,
        inactive: 0,
        total: p.codes.length,
      };
      p.codes.forEach((c) => {
        if (c.status === CodeStatus.AVAILABLE) counts.available += 1;
        else if (c.status === CodeStatus.ASSIGNED) counts.assigned += 1;
        else if (c.status === CodeStatus.USED) counts.used += 1;
        else if (c.status === CodeStatus.INACTIVE) counts.inactive += 1;
      });
      return {
        id: p.id,
        patientId: p.patientId,
        name: [p.firstName, p.lastName].filter(Boolean).join(" "),
        firstName: p.firstName,
        lastName: p.lastName,
        dob: p.dob,
        status: p.status,
        counts,
      };
    });

    return NextResponse.json({ patients: summary });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/codes error", err);
    return NextResponse.json({ error: "Unable to fetch codes." }, { status: 500 });
  }
}

async function handlePOST(req: NextRequest) {
  try {
    await ensureAdmin(req);
    const body = await req.json().catch(() => ({}));
    const patientId = typeof body.patientId === "string" ? body.patientId.trim() : "";
    const codesText = typeof body.codesText === "string" ? body.codesText : "";

    if (!patientId || !codesText.trim()) {
      return NextResponse.json({ error: "patientId and codesText are required." }, { status: 400 });
    }

    const lines = codesText
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      return NextResponse.json({ error: "No codes provided." }, { status: 400 });
    }

    const existingPatient = await prisma.patient.findUnique({ where: { id: patientId }, select: { id: true } });
    if (!existingPatient) {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }

    let seqStart = 1;
    const maxSeq = await prisma.stimulationCode.aggregate({
      where: { patientId },
      _max: { sequenceOrder: true },
    });
    if (typeof maxSeq._max.sequenceOrder === "number") {
      seqStart = maxSeq._max.sequenceOrder + 1;
    }

    const toCreate = lines.map((code: string, idx: number) => ({
      code,
      patientId,
      status: CodeStatus.AVAILABLE,
      sequenceOrder: seqStart + idx,
    }));

    const created: string[] = [];
    const failed: string[] = [];

    for (const item of toCreate) {
      try {
        const res = await prisma.stimulationCode.create({ data: item });
        created.push(res.code);
      } catch {
        failed.push(item.code);
      }
    }

    return NextResponse.json({ createdCount: created.length, failedCount: failed.length, failed });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("POST /api/admin/codes error", err);
    return NextResponse.json({ error: "Unable to add codes." }, { status: 500 });
  }
}

export const GET = withAdmin(ALL_ADMIN_ROLES, "VIEW", handleGET);

export const POST = withAdmin(ALL_ADMIN_ROLES, "EDIT", handlePOST);
