import { describe, expect, it } from "vitest";
import { trophyHistory, dailyProgress, fullDuration, studyPoints, studyRange } from "@/lib/study-progress";

describe("Self studies", () => {
  it("uses Monday to Sunday across year boundaries and handles leap years", () => {
    expect(studyRange("2027-01-01", "Week")).toMatchObject({ start: "2026-12-28", end: "2027-01-03" });
    expect(studyRange("2024-02-12", "Month")).toMatchObject({ previous: "2024-01-31", next: "2024-03-01", length: 29 });
    expect(studyRange("2026-12-31", "Day").next).toBe("2027-01-01");
  });

  it("counts minutes by day and session without treating future dates as missed days", () => {
    const day = "2026-12-22";
    const rows = [{ day, minutes: 120 }, { day, minutes: 200 }];
    expect(studyPoints(studyRange(day, "Day"), rows, day).map(p => p.minutes)).toEqual([0, 200, 320]);
    expect(studyPoints(studyRange(day, "Week"), rows, day).map(p => p.minutes)).toEqual([0, 320, null, null, null, null, null]);
    expect(fullDuration(320)).toBe("5 hr 20 min (320 min)");
  });

  it("counts consecutive study days once and gives students today to continue", () => {
    const rows = ["2026-12-23", "2026-12-23", "2026-12-22", "2026-12-20"].map(day => ({ day, minutes: 15 }));
    expect(dailyProgress("2026-12-23", rows)).toEqual({ minutes: 30, streak: 2 });
    expect(dailyProgress("2026-12-24", rows).streak).toBe(2);
    expect(dailyProgress("2026-12-25", rows).streak).toBe(0);
  });
});

it("awards each trophy once per day across courses and updates after a correction", () => {
  const rows = [{ day: "2026-12-27", minutes: 100 }, { day: "2026-12-27", minutes: 140 },
    { day: "2026-12-26", minutes: 360 }];
  const awards = trophyHistory(rows);
  expect(awards.map(a => a.earned.length)).toEqual([2, 2, 2, 1]);
  expect(awards[2].earned[0]).toEqual({ day: "2026-12-27", minutes: 240 });
  expect(trophyHistory(rows.slice(1)).map(a => a.earned.length)).toEqual([2, 2, 1, 1]);
});
