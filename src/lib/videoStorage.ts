import { put } from "@vercel/blob";

type UploadResult = {
  storageKey: string;
  storageUrl: string;
};

function requireBlobToken() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    throw new Error("Blob storage is not configured (missing BLOB_READ_WRITE_TOKEN).");
  }
  return token;
}

function buildPathname(patientLabel: string) {
  const safeLabel = patientLabel.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) || "patient";
  const timestamp = Date.now();
  return `recordings/${safeLabel}-${timestamp}.webm`;
}

export function isValidVercelBlobUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname.endsWith(".private.blob.vercel-storage.com") ||
        parsed.hostname.endsWith(".public.blob.vercel-storage.com") ||
        parsed.hostname.endsWith(".blob.vercel-storage.com"))
    );
  } catch {
    return false;
  }
}

export async function uploadRecordingBlob(file: Blob, patientLabel: string): Promise<UploadResult> {
  const token = requireBlobToken();
  const pathname = buildPathname(patientLabel);
  const uploaded = await put(pathname, file, {
    access: "private",
    token,
    contentType: file.type || "video/webm",
  });
  return {
    storageKey: uploaded.pathname || pathname,
    storageUrl: uploaded.url,
  };
}

export async function fetchPrivateBlob(url: string, extraHeaders?: HeadersInit) {
  if (!isValidVercelBlobUrl(url)) {
    throw new Error("Invalid recording storage URL.");
  }
  const parsed = new URL(url);
  const isPrivateBlob = parsed.hostname.endsWith(".private.blob.vercel-storage.com");
  const headers = new Headers(extraHeaders);
  if (isPrivateBlob) {
    const token = requireBlobToken();
    headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(url, { headers });
  if (!res.ok || !res.body) {
    throw new Error(`Unable to download recording (${res.status})`);
  }
  return res;
}
