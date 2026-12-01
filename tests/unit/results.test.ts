import { describe, expect, it } from "vitest";
import { validateBrandingImageDataUrl } from "@/server/results/branding";
import { computeGrade, computePositions } from "@/server/results/grading";

describe("computeGrade()", () => {
  it("computes WAEC A1-F9 grades by default", () => {
    expect(computeGrade(82).grade).toBe("A1");
    expect(computeGrade(72).grade).toBe("B2");
    expect(computeGrade(52).grade).toBe("C6");
    expect(computeGrade(35).grade).toBe("F9");
  });

  it("supports configurable A-F grading scale", () => {
    expect(computeGrade(75, "af").grade).toBe("A");
    expect(computeGrade(62, "af").grade).toBe("B");
    expect(computeGrade(30, "af").grade).toBe("F");
  });
});

describe("computePositions()", () => {
  it("assigns competition ranking with ties", () => {
    const pos = computePositions([
      { id: "s1", score: 280 },
      { id: "s2", score: 280 },
      { id: "s3", score: 250 },
      { id: "s4", score: 300 },
    ]);

    expect(pos.get("s4")).toBe(1);
    expect(pos.get("s1")).toBe(2);
    expect(pos.get("s2")).toBe(2);
    expect(pos.get("s3")).toBe(4);
  });
});

describe("validateBrandingImageDataUrl()", () => {
  it("accepts a valid PNG magic-byte image", () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const url = `data:image/png;base64,${pngBytes.toString("base64")}`;
    expect(validateBrandingImageDataUrl(url).ok).toBe(true);
  });

  it("rejects SVG images and spoofed MIME headers", () => {
    const svg = Buffer.from("<svg onload='alert(1)'></svg>").toString("base64");
    expect(validateBrandingImageDataUrl(`data:image/svg+xml;base64,${svg}`).ok).toBe(false);

    const fakePng = Buffer.from("not-a-png-header").toString("base64");
    expect(validateBrandingImageDataUrl(`data:image/png;base64,${fakePng}`).ok).toBe(false);
  });
});
