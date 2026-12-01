import { describe, expect, it } from "vitest";
import { formatAbsentAlertMessage } from "@/server/notifications/dispatch";

describe("formatAbsentAlertMessage()", () => {
  it("formats parent absence SMS with student name and date", () => {
    const msg = formatAbsentAlertMessage({
      studentName: "Chinedu Okafor",
      attendanceDate: "2026-12-01",
      guardianPhone: "+2348031234567",
    });

    expect(msg.to).toBe("+2348031234567");
    expect(msg.body).toContain("Chinedu Okafor");
    expect(msg.body).toContain("2026-12-01");
  });
});
