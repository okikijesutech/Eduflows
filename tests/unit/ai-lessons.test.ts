import { describe, expect, it } from "vitest";
import { generateLessonNoteFromScheme } from "@/server/ai/gateway";
import { assertNoPiiInPrompt } from "@/server/ai/pii-guard";

describe("NDPA 2023 PII prompt guard", () => {
  it("blocks phone numbers and email addresses from entering prompts", () => {
    expect(() => assertNoPiiInPrompt("Call parent 08031234567")).toThrow();
    expect(() => assertNoPiiInPrompt("Student email: student@school.ng")).toThrow();
    expect(() => assertNoPiiInPrompt("Focus on practical examples using water.")).not.toThrow();
  });

  it("rejects prompts containing PII inside generateLessonNoteFromScheme()", async () => {
    await expect(
      generateLessonNoteFromScheme({
        classLevel: "JSS 1",
        subject: "Basic Science",
        termName: "First Term",
        weekNumber: 1,
        topic: "Living Things",
        objectives: ["Define living things"],
        examAlignment: "BECE",
        teacherGuidance: "Include Chinedu (+2348031234567)",
      }),
    ).rejects.toThrow();
  });
});
