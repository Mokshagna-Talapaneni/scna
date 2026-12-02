// Edge-safe admin token verification using Web Crypto (middleware).
const ADMIN_SESSION_COOKIE = "admin_session";

function requireSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return null;
  }
  return secret;
}

async function hmacHex(message: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  const bytes = new Uint8Array(signature);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyAdminSessionTokenEdge(token: string) {
  const secret = requireSecret();
  if (!secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  const expected = await hmacHex(encodedPayload, secret);
  if (expected !== signature) return null;
  try {
    const decoded = decodeBase64Url(encodedPayload);
    return JSON.parse(decoded) as { adminRecordId: string; email: string; iat: number };
  } catch {
    return null;
  }
}

export { ADMIN_SESSION_COOKIE };

function decodeBase64Url(input: string) {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const decoder = new TextDecoder();
  return decoder.decode(bytes);
}
