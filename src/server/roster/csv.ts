import { z } from "zod";
import { normalizePhoneNumber } from "@/server/auth/phone";
import type { StudentImportRow } from "@/server/db/roster";

export const MAX_CSV_ROWS = 2000;

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Prevents CSV/spreadsheet formula injection (OWASP A03) by stripping
 * dangerous leading formula characters when importing or prefixing on export.
 */
export function sanitizeCsvText(value: string): string {
  const trimmed = value.trim();
  if (FORMULA_PREFIX_REGEX.test(trimmed)) {
    return trimmed.replace(/^[=+\-@\t\r]+/, "").trim();
  }
  return trimmed;
}

export function escapeCsvExportCell(value: string): string {
  const safe = FORMULA_PREFIX_REGEX.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function parseCsvLines(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i]!;
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

const rawRowSchema = z.object({
  admission_no: z.string().min(1, "admission_no is required").max(40),
  first_name: z.string().min(1, "first_name is required").max(80),
  last_name: z.string().min(1, "last_name is required").max(80),
  gender: z.enum(["M", "F", ""]).optional(),
  class_name: z.string().max(40).optional(),
  arm_name: z.string().max(40).optional(),
  guardian_name: z.string().min(1, "guardian_name is required").max(100),
  guardian_phone: z.string().min(1, "guardian_phone is required"),
  relationship: z.enum(["mother", "father", "guardian", ""]).optional(),
});

export interface CsvParseResult {
  rows: StudentImportRow[];
  errors: { row: number; message: string }[];
}

export function parseStudentRosterCsv(csvText: string): CsvParseResult {
  const matrix = parseCsvLines(csvText);
  if (matrix.length < 2) {
    return {
      rows: [],
      errors: [{ row: 1, message: "CSV must include headers and at least one row." }],
    };
  }

  const headers = matrix[0]!.map((h) => h.trim().toLowerCase());
  const dataLines = matrix.slice(1);

  if (dataLines.length > MAX_CSV_ROWS) {
    return {
      rows: [],
      errors: [{ row: 1, message: `CSV exceeds maximum of ${MAX_CSV_ROWS} rows per upload.` }],
    };
  }

  const rows: StudentImportRow[] = [];
  const errors: { row: number; message: string }[] = [];
  const seenAdmissions = new Set<string>();

  for (let idx = 0; idx < dataLines.length; idx++) {
    const lineNumber = idx + 2;
    const line = dataLines[idx]!;
    const record: Record<string, string> = {};

    headers.forEach((header, colIdx) => {
      record[header] = sanitizeCsvText(line[colIdx] ?? "");
    });

    const parsed = rawRowSchema.safeParse(record);
    if (!parsed.success) {
      errors.push({ row: lineNumber, message: parsed.error.issues[0]?.message ?? "Invalid row" });
      continue;
    }

    const normalizedPhone = normalizePhoneNumber(parsed.data.guardian_phone);
    if (!normalizedPhone) {
      errors.push({ row: lineNumber, message: "Invalid guardian_phone number" });
      continue;
    }

    if (seenAdmissions.has(parsed.data.admission_no)) {
      errors.push({
        row: lineNumber,
        message: `Duplicate admission_no '${parsed.data.admission_no}' in CSV`,
      });
      continue;
    }
    seenAdmissions.add(parsed.data.admission_no);

    rows.push({
      admissionNo: parsed.data.admission_no,
      firstName: parsed.data.first_name,
      lastName: parsed.data.last_name,
      gender: parsed.data.gender === "M" || parsed.data.gender === "F" ? parsed.data.gender : null,
      className: parsed.data.class_name || null,
      armName: parsed.data.arm_name || null,
      guardianName: parsed.data.guardian_name,
      guardianPhone: normalizedPhone,
      relationship:
        parsed.data.relationship === "mother" ||
        parsed.data.relationship === "father" ||
        parsed.data.relationship === "guardian"
          ? parsed.data.relationship
          : "guardian",
    });
  }

  return { rows, errors };
}
