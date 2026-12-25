import type { IGradeBand } from "@/modules/assessments/models";

/** Percentage = 100 * score / maximum (full precision). */
export function computePercentage(score: number | null | undefined, maxMarks: number): number | null {
  if (score === null || score === undefined || !Number.isFinite(score) || maxMarks <= 0) {
    return null;
  }
  return (100 * score) / maxMarks;
}

/**
 * Default overall percentage uses sum of earned points divided by sum of possible points
 * across eligible published scored results.
 */
export function computeWeightedOverall(
  results: Array<{ score: number | null; maxMarks: number; resultState: string }>
): { earned: number; possible: number; percentage: number | null; scoredCount: number; absentCount: number } {
  let earned = 0;
  let possible = 0;
  let scoredCount = 0;
  let absentCount = 0;

  for (const r of results) {
    if (r.resultState === "absent") {
      absentCount += 1;
      continue;
    }
    if (r.resultState === "scored" && r.score !== null && r.maxMarks > 0) {
      earned += r.score;
      possible += r.maxMarks;
      scoredCount += 1;
    }
  }

  return {
    earned,
    possible,
    percentage: possible > 0 ? (100 * earned) / possible : null,
    scoredCount,
    absentCount,
  };
}

/** Map a percentage to a configured non-overlapping grade scale. */
export function resolveGradeLabel(
  percentage: number | null,
  scale: IGradeBand[]
): string {
  if (percentage === null || !scale || scale.length === 0) return "";
  for (const band of scale) {
    if (percentage >= band.minPercent && percentage <= band.maxPercent) {
      return band.label;
    }
  }
  return "";
}

/**
 * Attendance rate = (present + late) / (present + late + absent) for finalized sessions.
 * Excused entries are excluded. Returns null when denominator is zero.
 */
export function computeAttendanceRate(counts: {
  present: number;
  late: number;
  absent: number;
  excused?: number;
}): number | null {
  const denom = counts.present + counts.late + counts.absent;
  if (denom <= 0) return null;
  return (100 * (counts.present + counts.late)) / denom;
}

/** Compute competition rankings with ties (1, 2, 2, 4). */
export function computeRankings<T extends { studentId: string; score: number }>(
  items: T[]
): Array<T & { rank: number; total: number }> {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const total = sorted.length;
  const ranked: Array<T & { rank: number; total: number }> = [];
  for (let i = 0; i < sorted.length; i++) {
    const rank = i > 0 && sorted[i].score === sorted[i - 1].score ? ranked[i - 1].rank : i + 1;
    ranked.push({ ...sorted[i], rank, total });
  }
  return ranked;
}
