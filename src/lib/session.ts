// Shared claim validation for Node and Edge. Times are Unix seconds.
export const SESSION_TTL_SECONDS = 60 * 60 * 24;
export type AdminRole = "ADMIN" | "SUB_ADMIN";
export type PatientSessionPayload = {
  patientRecordId: string;
  patientId: string;
  codeAssignmentId: string | null;
  iat: number;
  exp: number;
};
export type AdminSessionPayload = {
  adminRecordId: string;
  email: string;
  role: AdminRole;
  iat: number;
  exp: number;
};
function validTimes(value: Record<string, unknown>) {
  const now = Math.floor(Date.now() / 1000);
  return typeof value.iat === "number" && Number.isSafeInteger(value.iat) &&
    typeof value.exp === "number" && Number.isSafeInteger(value.exp) &&
    value.iat <= now && value.exp > now && value.exp > value.iat &&
    value.exp - value.iat <= SESSION_TTL_SECONDS;
}
export function isAdminSession(value: unknown): value is AdminSessionPayload {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return validTimes(v) && typeof v.adminRecordId === "string" && !!v.adminRecordId &&
    typeof v.email === "string" && !!v.email && (v.role === "ADMIN" || v.role === "SUB_ADMIN");
}
export function isPatientSession(value: unknown): value is PatientSessionPayload {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return validTimes(v) && typeof v.patientRecordId === "string" && !!v.patientRecordId &&
    typeof v.patientId === "string" && !!v.patientId &&
    (v.codeAssignmentId === null || (typeof v.codeAssignmentId === "string" && !!v.codeAssignmentId));
}
export function sessionTimes() {
  const iat = Math.floor(Date.now() / 1000);
  return { iat, exp: iat + SESSION_TTL_SECONDS };
}
