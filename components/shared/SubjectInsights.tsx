import { formatPercent } from "@/lib/format";
import { subjectInsights } from "@/modules/reporting/calculations";

export function SubjectInsights({ results, absent }: {
  results: Parameters<typeof subjectInsights>[0];
  absent: number;
}) {
  const subjects = subjectInsights(results);
  const best = subjects[0];
  if (!best) {
    return <p className="rounded-2xl border bg-card p-5">
      {absent ? "Check missed tests with the student. " : ""}
      Subject insights need at least one published score.
    </p>;
  }
  const focus = subjects.at(-1)!;
  const declining = subjects.find(s => s.change !== null && s.change < 0);
  const review = focus.percentage < 75 ? focus : declining;
  const tips = [];
  if (review) {
    tips.push(`Review “${review.review.title}” (${review.review.score}/${review.review.maxMarks}). Ask the student to explain one missed question, then retry it.`);
    tips.push(`Give a short ${review.name} quiz next week to check progress.`);
  } else {
    tips.push(`Try a harder ${best.name} question. Ask the student to explain each step.`);
  }
  if (absent) tips.push(`Check the ${absent} missed ${absent === 1 ? "test" : "tests"} and plan a catch-up.`);
  if (focus.scoredCount === 1) tips.push(`Check ${focus.name} again before drawing conclusions from one score.`);

  return <section className="grid gap-4 lg:grid-cols-2">
    <div className="rounded-[20px] border bg-card p-5">
      <h2 className="text-xl font-semibold">By subject</h2>
      <p className="mt-1 text-sm text-muted-foreground">Published scores · Highest first</p>
      <ul className="mt-3 divide-y">
        {subjects.map(subject => {
          const strength = subject.percentage >= 75;
          const status = strength ? "Strong" : subject.percentage < 50 ? "Needs support" : "Keep practising";
          return <li key={subject.subjectId} className="py-3">
            <div className="flex flex-wrap justify-between gap-2 font-semibold">
              <span>{subject.name}</span>
              <span className="tabular-nums">{formatPercent(subject.percentage)}</span>
            </div>
            <div className="my-2 h-2 rounded-full bg-muted">
              <div className={`h-full rounded-full ${strength ? "bg-primary" : "bg-edit"}`}
                style={{ width: `${Math.min(100, subject.percentage)}%` }} />
            </div>
            <p className="text-base text-muted-foreground">
              {status} · {subject.scoredCount} {subject.scoredCount === 1 ? "score" : "scores"}
              {subject.change != null && Math.abs(subject.change) >= 0.05 &&
                ` · ${subject.change > 0 ? "Up" : "Down"} ${Math.abs(subject.change).toFixed(1)} pts since last test`}
            </p>
          </li>;
        })}
      </ul>
    </div>
    <div className="space-y-3 rounded-[20px] border bg-card p-5">
      <h2 className="text-xl font-semibold">Quick tips</h2>
      <p className="font-medium text-primary">
        {review ? `Focus on ${review.name}` : "Build on strong results"}
      </p>
      <ul className="list-disc space-y-2 pl-5">
        {tips.map(tip => <li key={tip}>{tip}</li>)}
      </ul>
    </div>
  </section>;
}
