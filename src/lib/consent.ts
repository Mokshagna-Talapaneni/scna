// Pre-session acknowledgment shown before every session.
// The full IRB consent (4 pages) is signed in the lab at the first visit.
export const CONSENT_TEXT = `
Please read the following information carefully.

This website will guide you through a neuromodulation treatment. The instructions
are designed to help you follow your clinician's recommendations safely.

This site does not provide medical diagnosis or replace your healthcare provider.
If you feel unwell, unsafe, or unsure at any point, stop the treatment and contact
your clinician or emergency services immediately.

By checking the box below, you confirm that:
- You understand that this is an instructional tool only.
- You will follow any safety guidance given by your clinician.
- You will stop and seek help if you feel unwell or unsure.
`;

export const VIDEO_CONSENT_TEXT = `
By choosing "Yes" you consent to video recording during the session.
If you choose "No", the preview will stop, and you may continue without video.
`;

export const CONSENT_VERSION = "presession-v1-2026-12";
export const VIDEO_CONSENT_VERSION = "video-presession-v1-2026-12";

// Safety guard: blocks the patient flow if placeholder text ever ships.
export const CONSENT_CONFIGURATION_ERROR =
  "Consent text is not configured. Please contact the study team.";

export function consentNotConfigured(): boolean {
  const hasPlaceholder = (text: string) => !text.trim() || /\[[^\]]*\]/.test(text);
  return hasPlaceholder(CONSENT_TEXT) || hasPlaceholder(VIDEO_CONSENT_TEXT);
}