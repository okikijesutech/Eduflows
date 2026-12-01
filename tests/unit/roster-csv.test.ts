import { describe, expect, it } from "vitest";
import {
  escapeCsvExportCell,
  MAX_CSV_ROWS,
  parseStudentRosterCsv,
  sanitizeCsvText,
} from "@/server/roster/csv";

describe("CSV formula-injection sanitization", () => {
  it("strips dangerous leading formula characters on import", () => {
    expect(sanitizeCsvText("=CMD()")).toBe("CMD()");
    expect(sanitizeCsvText("@SUM(A1:A2)")).toBe("SUM(A1:A2)");
    expect(sanitizeCsvText("-1+1")).toBe("1+1");
  });

  it("prefixes formula characters on export", () => {
    expect(escapeCsvExportCell("=HYPERLINK()")).toBe("'=HYPERLINK()");
    expect(escapeCsvExportCell("Amina, Bello")).toBe('"Amina, Bello"');
  });
});

describe("parseStudentRosterCsv()", () => {
  it("parses valid student + guardian rows and normalizes Nigerian phones", () => {
    const csv = [
      "admission_no,first_name,last_name,gender,class_name,arm_name,guardian_name,guardian_phone,relationship",
      "ADM001,Chinedu,Okafor,M,JSS 1,A,Mrs Okafor,08031234567,mother",
      "ADM002,Amina,Bello,F,JSS 1,B,Alhaji Bello,+2348098765432,father",
    ].join("\n");

    const res = parseStudentRosterCsv(csv);
    expect(res.errors).toHaveLength(0);
    expect(res.rows).toHaveLength(2);
    expect(res.rows[0]?.guardianPhone).toBe("+2348031234567");
    expect(res.rows[1]?.guardianPhone).toBe("+2348098765432");
  });

  it("requires admission_no and rejects duplicate admission_no", () => {
    const csv = [
      "admission_no,first_name,last_name,guardian_name,guardian_phone",
      ",Chinedu,Okafor,Mrs Okafor,08031234567",
      "ADM001,Amina,Bello,Mr Bello,08031234568",
      "ADM001,Tunde,Ade,Mrs Ade,08031234569",
    ].join("\n");

    const res = parseStudentRosterCsv(csv);
    expect(res.errors).toHaveLength(2);
  });

  it("enforces MAX_CSV_ROWS limit", () => {
    const header = "admission_no,first_name,last_name,guardian_name,guardian_phone";
    const lines = Array.from(
      { length: MAX_CSV_ROWS + 1 },
      (_, i) => `ADM${i},First,Last,Guardian,08031234567`,
    );
    const res = parseStudentRosterCsv([header, ...lines].join("\n"));
    expect(res.errors[0]?.message).toContain(`${MAX_CSV_ROWS}`);
  });
});
