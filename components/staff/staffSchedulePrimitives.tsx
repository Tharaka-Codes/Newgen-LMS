"use client";

import * as React from "react";
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ScheduledCategory } from "@/modules/attendance/schedule";

export const STAFF_CATEGORY_STYLE: Record<
  ScheduledCategory,
  { badge: string; icon: React.ComponentType<{ className?: string }> }
> = {
  class: {
    badge: "bg-secondary text-primary border-border",
    icon: Users,
  },
  exam: {
    badge: "bg-primary text-primary-foreground border-primary",
    icon: GraduationCap,
  },
  test: {
    badge: "bg-accent text-accent-foreground border-border",
    icon: FileText,
  },
  mcq_quiz: {
    badge: "bg-warm-surface text-warm border-border",
    icon: ClipboardCheck,
  },
  paper: {
    badge: "bg-muted text-foreground border-border",
    icon: BookOpen,
  },
  assignment: {
    badge: "bg-secondary text-secondary-foreground border-border",
    icon: FileText,
  },
};

export function getLocalIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export function formatReadableDate(dateStr: string): string {
  if (!dateStr) return "";
  const parsed = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const base = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return dateStr;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

/**
 * Safely hydrates the current client calendar date after mount to stay compliant
 * with Next.js 16 prerender rules and React Compiler lint constraints.
 */
export function useClientDateState() {
  const [selectedDate, setSelectedDate] = React.useState("");
  const [todayDate, setTodayDate] = React.useState("");

  React.useEffect(() => {
    const localIso = getLocalIsoDate();
    const timer = setTimeout(() => {
      setTodayDate(localIso);
      setSelectedDate((prev) => prev || localIso);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  return { selectedDate, setSelectedDate, todayDate };
}

export interface StaffScheduleFilterTab<T extends string> {
  key: T;
  label: string;
  count: number;
}

export function StaffScheduleHero<T extends string>({
  title,
  selectedDate,
  todayDate,
  onDateChange,
  filterTabs,
  activeFilter,
  onFilterChange,
  summaryBadgeLabel,
  totalScheduled,
  summarySubtitle,
  statTiles,
}: {
  title: string;
  selectedDate: string;
  todayDate: string;
  onDateChange: (nextDate: string) => void;
  filterTabs: Array<StaffScheduleFilterTab<T>>;
  activeFilter: T;
  onFilterChange: (nextFilter: T) => void;
  summaryBadgeLabel: string;
  totalScheduled: number;
  summarySubtitle: string;
  statTiles: [
    { label: string; value: number },
    { label: string; value: number },
  ];
}) {
  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      <div className="lg:col-span-8 bg-card border border-border rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              {selectedDate ? formatReadableDate(selectedDate) : "Loading date…"}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
              {title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => selectedDate && onDateChange(shiftIsoDate(selectedDate, -1))}
              disabled={!selectedDate}
              aria-label="Previous day"
              className="size-10 rounded-xl bg-background hover:bg-secondary border border-border flex items-center justify-center text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            <div className="relative">
              <Calendar aria-hidden="true" className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                aria-label="Select date"
                value={selectedDate}
                onChange={(e) => onDateChange(e.target.value)}
                className="h-10 pl-9 pr-3 rounded-xl bg-background border border-input text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <button
              type="button"
              onClick={() => selectedDate && onDateChange(shiftIsoDate(selectedDate, 1))}
              disabled={!selectedDate}
              aria-label="Next day"
              className="size-10 rounded-xl bg-background hover:bg-secondary border border-border flex items-center justify-center text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
            {todayDate && selectedDate !== todayDate && (
              <button
                type="button"
                onClick={() => onDateChange(todayDate)}
                className="h-10 px-3 rounded-xl bg-secondary hover:bg-accent text-primary text-xs font-semibold transition-colors cursor-pointer"
              >
                Today
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onFilterChange(tab.key)}
              className={cn(
                "min-h-9 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer",
                activeFilter === tab.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:text-foreground border border-border"
              )}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-4 bg-primary text-primary-foreground rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-primary-foreground/80">
              {summaryBadgeLabel}
            </span>
            <span className="text-xs font-medium text-primary-foreground/80">
              {selectedDate === todayDate ? "Today" : selectedDate || "—"}
            </span>
          </div>
          <p className="text-3xl sm:text-4xl font-bold tabular-nums">{totalScheduled}</p>
          <p className="text-xs text-primary-foreground/80 mt-1">{summarySubtitle}</p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-primary-foreground/20">
          {statTiles.map((tile) => (
            <div key={tile.label} className="bg-primary-foreground/10 rounded-xl p-2.5">
              <p className="text-[11px] text-primary-foreground/80 font-medium">{tile.label}</p>
              <p className="text-lg font-bold tabular-nums mt-0.5">{tile.value}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
