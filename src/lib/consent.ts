export const CONSENT_TEXT = "[CONSENT TEXT FROM IRB]";
export const VIDEO_CONSENT_TEXT = "[VIDEO CONSENT TEXT FROM IRB]";
export const CONSENT_VERSION = "irb-placeholder-v1";
export const VIDEO_CONSENT_VERSION = "video-irb-placeholder-v1";
export const CONSENT_CONFIGURATION_ERROR = "Consent text is not configured. Please contact the study team.";
export function consentNotConfigured() {
  return process.env.VERCEL_ENV === "production" && (CONSENT_TEXT.includes("[") || VIDEO_CONSENT_TEXT.includes("["));
}
