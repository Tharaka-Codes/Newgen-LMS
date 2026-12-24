import { describe, expect, it } from "vitest";
import { formatGradeRange, teacherTime } from "@/components/teacher/TeacherUI";

describe("TeacherUI display helpers", () => {
  it("condenses continuous grade ranges", () => {
    expect(formatGradeRange([6, 7, 8, 9, 10, 11])).toBe("Grades 6–11");
    expect(formatGradeRange([10, 8, 9])).toBe("Grades 8–10");
  });

  it("lists non-consecutive grades accurately", () => {
    expect(formatGradeRange([6, 8, 10])).toBe("Grades 6, 8, 10");
    expect(formatGradeRange([11, 7, 9, 7])).toBe("Grades 7, 9, 11");
  });

  it("handles single and empty grade lists", () => {
    expect(formatGradeRange([11])).toBe("Grade 11");
    expect(formatGradeRange([])).toBe("Grades 6–11");
    expect(formatGradeRange(undefined)).toBe("Grades 6–11");
  });

  it("formats 24-hour times into 12-hour display", () => {
    expect(teacherTime("09:05")).toBe("9:05 AM");
    expect(teacherTime("14:30")).toBe("2:30 PM");
    expect(teacherTime("00:00")).toBe("12:00 AM");
    expect(teacherTime("")).toBe("");
  });
});
