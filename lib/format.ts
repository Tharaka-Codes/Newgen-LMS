import crypto from "crypto";

export const DAYS_OF_WEEK = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Format a date consistently like "24 Dec 2026" in the given IANA timezone. */
export function formatLocalDate(
  dateInput: Date | string | null | undefined,
  timezone = "Asia/Colombo"
): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Return YYYY-MM-DD in the given IANA timezone. */
export function toLocalDateKey(dateInput: Date = new Date(), timezone = "Asia/Colombo"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dateInput);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function formatLocalTime(
  dateInput: Date | string | null | undefined,
  timezone = "Asia/Colombo"
): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function formatTimeRange(start: string, end: string): string {
  const fmt = (hhmm: string) => {
    const [hStr, mStr] = hhmm.split(":");
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
    const suffix = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

/** Collapse only truly consecutive grades into ranges, e.g. [6,7,8,10,11] -> "Grades 6–8, 10–11". */
export function formatGradeRanges(grades: number[]): string {
  const unique = Array.from(new Set(grades.filter((g) => Number.isInteger(g)))).sort((a, b) => a - b);
  if (unique.length === 0) return "All grades";
  const parts: string[] = [];
  let start = unique[0];
  let end = unique[0];
  for (let i = 1; i < unique.length; i++) {
    if (unique[i] === end + 1) {
      end = unique[i];
    } else {
      parts.push(start === end ? `${start}` : `${start}–${end}`);
      start = unique[i];
      end = unique[i];
    }
  }
  parts.push(start === end ? `${start}` : `${start}–${end}`);
  return `Grade${unique.length === 1 ? "" : "s"} ${parts.join(", ")}`;
}

export function formatScheduleSummary(
  schedule: Array<{ dayOfWeek: number; startTime: string; endTime: string }>
): string {
  if (!schedule || schedule.length === 0) return "No schedule yet";
  const ordered = [...schedule].sort((a, b) => {
    const dayA = a.dayOfWeek === 0 ? 7 : a.dayOfWeek;
    const dayB = b.dayOfWeek === 0 ? 7 : b.dayOfWeek;
    return dayA - dayB || a.startTime.localeCompare(b.startTime);
  });
  return ordered
    .map((slot) => `${SHORT_DAYS[slot.dayOfWeek] ?? "Day"} ${formatTimeRange(slot.startTime, slot.endTime)}`)
    .join(", ");
}

export function slugify(input: string, withSuffix = true): string {
  const base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const safeBase = base || "item";
  if (!withSuffix) return safeBase;
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${safeBase}-${suffix}`;
}

/** Escape a CSV cell and mitigate spreadsheet formula injection. */
export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str);
  const safe = needsFormulaGuard ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(","));
  }
  return lines.join("\r\n");
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "No data";
  return `${value.toFixed(1)}%`;
}

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "-");
}

export function normalizeAdmissionNumber(num: string): string {
  return num.trim().toUpperCase();
}
