export type Period = "Day" | "Week" | "Month";
type Session = { day: string; minutes: number };

export function duration(minutes: number) {
  if (minutes < 60) return minutes + " min";
  const rest = minutes % 60;
  return Math.floor(minutes / 60) + " hr" + (rest ? " " + rest + " min" : "");
}

export function fullDuration(minutes: number) {
  return duration(minutes) + (minutes >= 60 ? " (" + minutes + " min)" : "");
}

// The API sends calendar dates in the center's timezone. Use UTC only for date arithmetic.
function shift(day: string, offset: number) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function studyRange(anchor: string, period: Period) {
  const date = new Date(anchor);
  if (period === "Month") date.setUTCDate(1);
  if (period === "Week") date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  const start = date.toISOString().slice(0, 10);
  const length = period === "Month"
    ? new Date(date.setUTCMonth(date.getUTCMonth() + 1, 0)).getUTCDate()
    : period === "Week" ? 7 : 1;
  const end = shift(start, length - 1);
  return { start, end, previous: shift(start, -1), next: shift(end, 1), length };
}

const label = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function studyPoints(range: ReturnType<typeof studyRange>, rows: Session[], today: string) {
  // No start times are recorded. Show accumulated study time in logging order for a single day.
  if (range.length === 1) {
    let total = 0;
    return [{ label: "Start", minutes: 0 }, ...rows.slice().reverse().map((row, i) => {
      total += row.minutes;
      return { label: "#" + (i + 1), minutes: total };
    })];
  }
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.day, (totals.get(row.day) ?? 0) + row.minutes);
  return Array.from({ length: range.length }, (_, i) => {
    const day = shift(range.start, i);
    return { label: label.format(new Date(day)), minutes: day > today ? null : totals.get(day) ?? 0 };
  });
}

export function dailyProgress(today: string, entries: Session[]) {
  const days = new Set(entries.map(row => row.day));
  const minutes = entries.reduce((sum, row) => row.day === today ? sum + row.minutes : sum, 0);
  let streak = 0;
  for (let day = minutes ? today : shift(today, -1); days.has(day); day = shift(day, -1)) streak++;
  return { minutes, streak };
}

export const trophies = [
  { name: "First Steps", target: 30, metal: "bronze" },
  { name: "Focus Star", target: 120, metal: "silver" },
  { name: "Study Champ", target: 240, metal: "gold" },
  { name: "Book Master", target: 360, metal: "emerald" },
] as const;

export function trophyHistory(entries: Session[]) {
  const totals = new Map<string, number>();
  for (const { day, minutes } of entries) totals.set(day, (totals.get(day) ?? 0) + minutes);
  const days = Array.from(totals, ([day, minutes]) => ({ day, minutes }))
    .sort((a, b) => b.day.localeCompare(a.day));
  return trophies.map(trophy => ({
    ...trophy, earned: days.filter(day => day.minutes >= trophy.target),
  }));
}
