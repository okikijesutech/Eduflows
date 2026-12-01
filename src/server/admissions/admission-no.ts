/**
 * Formats an admission number using a school's configurable pattern.
 * Supported tokens:
 *   {PREFIX}  -> e.g. "KCA" or "ADM"
 *   {YYYY}    -> 4-digit year, e.g. "2026"
 *   {YY}      -> 2-digit year, e.g. "26"
 *   {CLASS}   -> sanitized class code, e.g. "JSS1"
 *   {SEQ:n}   -> zero-padded sequence number (default 4 digits)
 */
export function formatAdmissionNumber(input: {
  format: string;
  prefix: string;
  seq: number;
  className?: string | null;
  year?: number;
}): string {
  const year = input.year ?? new Date().getFullYear();
  const yyyy = String(year);
  const yy = yyyy.slice(-2);
  const classCode = (input.className ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);

  return input.format
    .replaceAll("{PREFIX}", input.prefix.trim().toUpperCase())
    .replaceAll("{YYYY}", yyyy)
    .replaceAll("{YY}", yy)
    .replaceAll("{CLASS}", classCode)
    .replace(/\{SEQ(?::(\d+))?\}/g, (_, widthStr?: string) => {
      const width = Math.min(8, Math.max(1, Number(widthStr ?? 4)));
      return String(input.seq).padStart(width, "0");
    });
}
