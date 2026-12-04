import { get } from "@vercel/blob";

export const MAX_RECORDING_BYTES = 300 * 1024 * 1024;
export function recordingPath(id: string) { return `recordings/${id}.webm`; }

export async function fetchPrivateBlob(pathname: string, range?: string | null) {
  // Never turn an arbitrary URL from the database/browser into an authenticated fetch.
  // Historical keys are allowed only within this store's recordings/ namespace.
  if (!/^recordings\/[a-zA-Z0-9_-]+\.webm$/.test(pathname)) throw new Error("Invalid recording path");
  const blob = await get(pathname, { access: "private", useCache: false, ...(range ? { headers: { range } } : {}) });
  if (!blob || !blob.stream) throw new Error("Recording unavailable");
  return blob;
}
