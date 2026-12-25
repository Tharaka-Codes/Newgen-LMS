import { describe, expect, it } from "vitest";
import {
  computeAttendanceRate,
  computePercentage,
  computeRankings,
  computeWeightedOverall,
  resolveGradeLabel,
} from "@/modules/reporting/calculations";
import { DEFAULT_GRADE_BANDS } from "@/modules/assessments/models";
import { escapeCsvCell, formatGradeRanges } from "@/lib/format";

describe("Deterministic reporting calculations", () => {
  it("computes percentages accurately including zero scores", () => {
    expect(computePercentage(8, 10)).toBe(80);
    expect(computePercentage(0, 10)).toBe(0);
    expect(computePercentage(null, 10)).toBeNull();
  });

  it("computes weighted overall excluding absences", () => {
    const out = computeWeightedOverall([
      { score: 8, maxMarks: 10, resultState: "scored" },
      { score: 16, maxMarks: 20, resultState: "scored" },
      { score: null, maxMarks: 50, resultState: "absent" },
    ]);
    expect(out.earned).toBe(24);
    expect(out.possible).toBe(30);
    expect(out.percentage).toBe(80);
    expect(out.absentCount).toBe(1);
  });

  it("maps percentages to grade bands without overlaps", () => {
    expect(resolveGradeLabel(80, DEFAULT_GRADE_BANDS)).toBe("A");
    expect(resolveGradeLabel(74.9, DEFAULT_GRADE_BANDS)).toBe("B");
    expect(resolveGradeLabel(20, DEFAULT_GRADE_BANDS)).toBe("W");
  });

  it("calculates attendance rate excluding excused", () => {
    const rate = computeAttendanceRate({ present: 3, late: 1, absent: 1, excused: 4 });
    expect(rate).toBe(80);
    expect(computeAttendanceRate({ present: 0, late: 0, absent: 0, excused: 2 })).toBeNull();
  });

  it("computes competition rankings with ties", () => {
    const ranked = computeRankings([
      { studentId: "s1", score: 90 },
      { studentId: "s2", score: 80 },
      { studentId: "s3", score: 80 },
      { studentId: "s4", score: 50 },
    ]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 2, 4]);
  });

  it("collapses only consecutive grades into ranges", () => {
    expect(formatGradeRanges([6, 7, 8, 10, 11])).toBe("Grades 6–8, 10–11");
    expect(formatGradeRanges([10])).toBe("Grade 10");
  });

  it("escapes CSV cells and protects against formula injection", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("Normal, text")).toBe('"Normal, text"');
  });
});
