export const MAX_BRANDING_IMAGE_BYTES = 512 * 1024; // 512 kB

const ALLOWED_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

function hasValidMagicBytes(bytes: Uint8Array, mime: string): boolean {
  if (mime === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (mime === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

/**
 * Validates a base64 data URL for school logos/stamps.
 * Rejects SVG (XSS risk), oversized payloads, and spoofed MIME headers.
 */
export function validateBrandingImageDataUrl(dataUrl: string): {
  ok: boolean;
  error?: string;
} {
  const match = /^data:(image\/[a-z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    return { ok: false, error: "Invalid base64 image data URL." };
  }

  const mime = match[1]!;
  const base64 = match[2]!;

  if (!ALLOWED_IMAGE_MIME.has(mime)) {
    return { ok: false, error: "Only PNG, JPEG, and WebP images are allowed (SVG rejected)." };
  }

  const buffer = Buffer.from(base64, "base64");
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_BRANDING_IMAGE_BYTES) {
    return { ok: false, error: "Image must be between 1 byte and 512 kB." };
  }

  if (!hasValidMagicBytes(buffer, mime)) {
    return { ok: false, error: "Image bytes do not match declared MIME type." };
  }

  return { ok: true };
}
