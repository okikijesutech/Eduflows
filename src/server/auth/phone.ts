/**
 * Normalizes Nigerian and E.164 phone numbers to +234... / +<E164>.
 * Returns null if the input cannot be parsed as a valid phone number.
 */
export function normalizePhoneNumber(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, "").trim();
  if (!cleaned) return null;

  // Local Nigerian format: 08031234567 -> +2348031234567
  if (/^0[789][01]\d{8}$/.test(cleaned)) {
    return `+234${cleaned.slice(1)}`;
  }

  // Missing leading +: 2348031234567 -> +2348031234567
  if (/^234[789][01]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }

  // Standard E.164 (+ followed by 8 to 15 digits)
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }

  return null;
}
