import type { ReactNode } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

export const teacherPanel = "min-w-0 rounded-2xl border border-border bg-background p-4 sm:p-5";
export const teacherCard = "flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-border bg-background p-4 sm:p-5 card-themed";
export const teacherCardFooter = "mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3 text-sm";
export const teacherField = "min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground";
export const teacherPrimary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer";
export const teacherSuccess = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-success px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-success/90 disabled:opacity-50 cursor-pointer";
export const teacherDestructive = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50 cursor-pointer";
export const teacherNeutralBtn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer";
export const teacherAction = "inline-flex min-h-9 items-center rounded-lg text-sm font-semibold text-primary hover:underline cursor-pointer";
export const teacherActionNeutral = "inline-flex min-h-9 items-center rounded-lg text-sm font-semibold text-foreground hover:text-primary hover:underline cursor-pointer";
export const teacherActionAdd = "inline-flex min-h-9 items-center rounded-lg text-sm font-semibold text-success hover:underline cursor-pointer";
export const teacherActionDelete = "inline-flex min-h-9 items-center rounded-lg text-sm font-semibold text-destructive hover:underline cursor-pointer";

export function TeacherHeading({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight break-words sm:text-4xl">{title}</h1>
        {subtitle && <div className="mt-1.5 text-sm text-muted-foreground">{subtitle}</div>}
      </div>
      {action}
    </div>
  );
}

export function TeacherSearch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block w-full min-w-0 sm:max-w-xs">
      <span className="sr-only">{label}</span>
      <Search aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={label} className={cn(teacherField, "pl-9")} />
    </label>
  );
}

export function TeacherViewSwitch({
  value,
  onChange,
}: {
  value: "cards" | "table";
  onChange: (next: "cards" | "table") => void;
}) {
  return (
    <div role="group" aria-label="View mode" className="inline-flex min-h-11 items-center rounded-xl border border-border bg-card p-1">
      <button
        type="button"
        aria-pressed={value === "cards"}
        onClick={() => onChange("cards")}
        className={cn(
          "min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer",
          value === "cards" ? "bg-background text-primary shadow-2xs" : "text-muted-foreground hover:text-foreground"
        )}
      >
        Cards
      </button>
      <button
        type="button"
        aria-pressed={value === "table"}
        onClick={() => onChange("table")}
        className={cn(
          "min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer",
          value === "table" ? "bg-background text-primary shadow-2xs" : "text-muted-foreground hover:text-foreground"
        )}
      >
        Table
      </button>
    </div>
  );
}

export function TeacherPagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (next: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-sm">
      <span className="text-muted-foreground tabular-nums">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className={teacherNeutralBtn}
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className={teacherNeutralBtn}
        >
          Next
        </button>
      </div>
    </div>
  );
}

export function TeacherLink({ href, children, neutral = false }: { href: string; children: ReactNode; neutral?: boolean }) {
  return (
    <Link href={href} className={neutral ? teacherActionNeutral : teacherAction}>
      {children}
    </Link>
  );
}

export function TeacherStatus({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground" role={retry ? "alert" : "status"}>
      <p>{children}</p>
      {retry && <button type="button" className={cn(teacherAction, "mt-2")} onClick={retry}>Try again</button>}
    </div>
  );
}

export function teacherDate(value?: string) {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

export function teacherTime(value?: string) {
  if (!value || !/^\d{1,2}:\d{2}$/.test(value)) return "";
  const [hour, minute] = value.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

export function formatGradeRange(grades?: number[] | null): string {
  if (!grades || grades.length === 0) return "Grades 6–11";
  const sorted = Array.from(new Set(grades.filter((n) => Number.isFinite(n)))).sort((a, b) => a - b);
  if (sorted.length === 0) return "Grades 6–11";
  if (sorted.length === 1) return `Grade ${sorted[0]}`;
  const isContinuous = sorted[sorted.length - 1] - sorted[0] === sorted.length - 1;
  return isContinuous
    ? `Grades ${sorted[0]}–${sorted[sorted.length - 1]}`
    : `Grades ${sorted.join(", ")}`;
}
