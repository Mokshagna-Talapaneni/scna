import { isAdminSession } from "./session";
export const ADMIN_SESSION_COOKIE = "admin_session";

export async function verifyAdminSessionTokenEdge(token: string) {
  try {
    const secret = process.env.AUTH_SECRET;
    if (!secret || token.length > 4096) return null;
    const parts = token.split(".");
    if (parts.length !== 2 || !/^[a-f0-9]{64}$/.test(parts[1])) return null;
    const [encoded, signature] = parts;
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const bytes = Uint8Array.from(signature.match(/.{2}/g)!, (b) => parseInt(b, 16));
    // Native Web Crypto verification avoids a JS string comparison of the MAC.
    if (!await crypto.subtle.verify("HMAC", key, bytes, encoder.encode(encoded))) return null;
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    const payload: unknown = JSON.parse(new TextDecoder().decode(
      Uint8Array.from(binary, (c) => c.charCodeAt(0))));
    return isAdminSession(payload) ? payload : null;
  } catch {
    return null;
  }
}
