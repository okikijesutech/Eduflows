const PHONE_PATTERN = /(?:\+?\d{1,3}[\s-]?)?(?:0[789][01]\d{8}|\d{3}[\s-]?\d{3}[\s-]?\d{4})/;
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

/**
 * NDPA 2023 guard: ensures zero student/personal PII (phone numbers, emails)
 * ever enters an AI prompt.
 */
export function assertNoPiiInPrompt(text: string): void {
  if (PHONE_PATTERN.test(text)) {
    throw new Error("Blocked AI prompt: potential phone number PII detected.");
  }
  if (EMAIL_PATTERN.test(text)) {
    throw new Error("Blocked AI prompt: potential email PII detected.");
  }
}
