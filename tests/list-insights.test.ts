import { expect, it } from "vitest";
import { subjectInsights } from "@/modules/reporting/calculations";
import { listQuery } from "@/core/list-query";

it("weights scores by points, keeps zero and ignores absent and unmarked work", () => {
  const item = { subjectId: "m", subjectName: "Math", title: "Quiz", score: 8, maxMarks: 10, resultState: "scored" };
  const subjects = subjectInsights([
    item,
    { ...item, title: "Exam", score: 0, maxMarks: 30 },
    { ...item, score: null, resultState: "absent" },
    { ...item, score: null, resultState: "unmarked" },
    { ...item, subjectId: "s", subjectName: "Science" },
  ]);
  expect(subjects.map(s => s.percentage)).toEqual([80, 20]);
  expect(subjects[0].change).toBeNull();
  expect(subjects[1]).toMatchObject({ scoredCount: 2, change: 80, review: { title: "Exam", score: 0 } });
  expect(subjectInsights([])).toEqual([]);
});

it("escapes literal searches and bounds pagination", () => {
  const url = "https://example.test/?q=a.b&filter=class&page=";
  const query = listQuery(new Request(url + "1"), ["title"], "scope");
  expect(query.match).toEqual({ scope: "class", $or: [{ title: { $regex: "a\\.b", $options: "i" } }] });
  expect(query.skip).toBe(query.size);
  expect(() => listQuery(new Request(url + "-1"), ["title"], "scope")).toThrow();
});
