import { describe, expect, it } from "vitest";
import { formatAdmissionNumber } from "@/server/admissions/admission-no";

describe("formatAdmissionNumber()", () => {
  it("formats default and custom school admission number patterns", () => {
    expect(
      formatAdmissionNumber({
        format: "{PREFIX}/{YYYY}/{SEQ:4}",
        prefix: "kca",
        seq: 7,
        year: 2026,
      }),
    ).toBe("KCA/2026/0007");

    expect(
      formatAdmissionNumber({
        format: "{PREFIX}-{YY}-{CLASS}-{SEQ:3}",
        prefix: "LGS",
        seq: 42,
        className: "JSS 1",
        year: 2026,
      }),
    ).toBe("LGS-26-JSS1-042");
  });
});
