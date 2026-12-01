import type { GradingScale } from "@/server/db";

export interface GradeResult {
  grade: string;
  remark: string;
}

export function computeGrade(total: number, scale: GradingScale = "waec"): GradeResult {
  if (scale === "af") {
    if (total >= 70) return { grade: "A", remark: "Excellent" };
    if (total >= 60) return { grade: "B", remark: "Very Good" };
    if (total >= 50) return { grade: "C", remark: "Good" };
    if (total >= 45) return { grade: "D", remark: "Pass" };
    if (total >= 40) return { grade: "E", remark: "Fair" };
    return { grade: "F", remark: "Fail" };
  }

  // Default Nigerian WAEC grading scale (A1 - F9)
  if (total >= 75) return { grade: "A1", remark: "Excellent" };
  if (total >= 70) return { grade: "B2", remark: "Very Good" };
  if (total >= 65) return { grade: "B3", remark: "Good" };
  if (total >= 60) return { grade: "C4", remark: "Credit" };
  if (total >= 55) return { grade: "C5", remark: "Credit" };
  if (total >= 50) return { grade: "C6", remark: "Credit" };
  if (total >= 45) return { grade: "D7", remark: "Pass" };
  if (total >= 40) return { grade: "E8", remark: "Pass" };
  return { grade: "F9", remark: "Fail" };
}

/**
 * Computes competition ranking (1, 2, 2, 4) for a list of { id, score } items.
 */
export function computePositions<T extends { id: string; score: number }>(
  items: readonly T[],
): Map<string, number> {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const positions = new Map<string, number>();

  let prevScore: number | null = null;
  let prevRank = 0;

  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i]!;
    const rank = prevScore === item.score ? prevRank : i + 1;
    positions.set(item.id, rank);
    prevScore = item.score;
    prevRank = rank;
  }

  return positions;
}
