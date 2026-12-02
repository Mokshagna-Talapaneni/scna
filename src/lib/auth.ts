import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import crypto from "crypto";

export const PATIENT_SESSION_COOKIE = "patient_session";
export const ADMIN_SESSION_COOKIE = "admin_session";

import { isAdminSession, isPatientSession, type AdminSessionPayload, type PatientSessionPayload } from "./session";
export type { AdminSessionPayload, PatientSessionPayload } from "./session";

function requireSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not set");
  }
  return secret;
}

function signPayload(encodedPayload: string) {
  const secret = requireSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("hex");
}

function encodePayload(payload: PatientSessionPayload | AdminSessionPayload) {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodePayload<T>(encoded: string): T {
  const decoded = Buffer.from(encoded, "base64url").toString("utf8");
  return JSON.parse(decoded) as T;
}

export function createPatientSessionToken(payload: PatientSessionPayload) {
  const encodedPayload = encodePayload(payload);
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifyPatientSessionToken(token: string): PatientSessionPayload | null {
  const payload = verifyToken(token);
  return isPatientSession(payload) ? payload : null;
}

export async function getPatientSession(): Promise<PatientSessionPayload | null> {
  try {
    const store = await cookies();
    const token = store.get(PATIENT_SESSION_COOKIE)?.value;
    if (!token) return null;
    return verifyPatientSessionToken(token);
  } catch (err) {
    console.error("Failed to read patient session", err);
    return null;
  }
}

export function createAdminSessionToken(payload: AdminSessionPayload) {
  const encodedPayload = encodePayload(payload);
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifyAdminSessionToken(token: string): AdminSessionPayload | null {
  const payload = verifyToken(token);
  return isAdminSession(payload) ? payload : null;
}
function verifyToken(token: string): unknown {
  try {
    if (token.length > 4096) return null;
    const parts = token.split(".");
    if (parts.length !== 2 || !/^[a-f0-9]{64}$/.test(parts[1])) return null;
    const [encoded, signature] = parts;
    if (!crypto.timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(signPayload(encoded), "hex"))) return null;
    return decodePayload<unknown>(encoded);
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  try {
    const store = await cookies();
    const token = store.get(ADMIN_SESSION_COOKIE)?.value;
    if (!token) return null;
    return verifyAdminSessionToken(token);
  } catch (err) {
    console.error("Failed to read admin session", err);
    return null;
  }
}

type CookieStore = { get(name: string): { value?: string } | undefined };

export function getAdminSessionFromCookies(store: CookieStore): AdminSessionPayload | null {
  try {
    const token = store.get(ADMIN_SESSION_COOKIE)?.value;
    if (!token) return null;
    return verifyAdminSessionToken(token);
  } catch (err) {
    console.error("Failed to read admin session from provided cookies", err);
    return null;
  }
}

export function getPatientSessionFromCookies(
  store: CookieStore
): PatientSessionPayload | null {
  try {
    const token = store.get(PATIENT_SESSION_COOKIE)?.value;
    if (!token) return null;
    return verifyPatientSessionToken(token);
  } catch (err) {
    console.error("Failed to read patient session from provided cookies", err);
    return null;
  }
}

function parseCookieHeader(header?: string | null) {
  const out: Record<string, string> = {};
  if (!header) return out;
  header.split(";").forEach((part) => {
    const [key, ...rest] = part.split("=");
    if (!key || !rest.length) return;
    out[key.trim()] = rest.join("=").trim();
  });
  return out;
}

export function getAdminSessionFromRequestHeaders(headers: Headers): AdminSessionPayload | null {
  const parsed = parseCookieHeader(headers.get("cookie"));
  const token = parsed[ADMIN_SESSION_COOKIE];
  if (!token) return null;
  return verifyAdminSessionToken(token) ?? null;
}

function setCookie(
  res: NextResponse,
  name: string,
  value: string,
  maxAgeSeconds: number | undefined = 60 * 60 * 24
) {
  res.cookies.set({
    name,
    value,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export function setPatientSessionCookie(res: NextResponse, payload: PatientSessionPayload) {
  const token = createPatientSessionToken(payload);
  setCookie(res, PATIENT_SESSION_COOKIE, token, 60 * 60 * 24);
}

export function clearPatientSession(res: NextResponse) {
  setCookie(res, PATIENT_SESSION_COOKIE, "", 0);
}

export function setAdminSessionCookie(res: NextResponse, payload: AdminSessionPayload) {
  const token = createAdminSessionToken(payload);
  setCookie(res, ADMIN_SESSION_COOKIE, token, 60 * 60 * 24);
}

export function clearAdminSession(res: NextResponse) {
  setCookie(res, ADMIN_SESSION_COOKIE, "", 0);
}
