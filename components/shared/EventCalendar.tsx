"use client";

/*
 * EventCalendar
 * Adapted from mors-component-library (https://github.com/murad-sinatra/mors-component-library)
 * Original author: Murad — MIT License
 * Adapted for Newgen LMS with semantic globals.css tokens and read-only daily agenda display.
 */

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useListFilters } from "./useListFilters";
import { ActionButton } from "@/components/shared/ActionButton";

export type EventTone = "accent" | "success" | "warning" | "danger" | "info" | "neutral";

export interface CalendarEvent {
  id: string;
  title: string;
  /** Local date string YYYY-MM-DD (avoids timezone shifts) */
  dateKey?: string;
  weekday?: number;
  /** Optional clock time, displayed as-is (e.g. `15:30`). */
  time?: string;
  description?: string;
  category?: string;
  href?: string;
  tone?: EventTone;
}

export interface EventCalendarProps {
  events: CalendarEvent[];
  initialDateKey?: string;
  weekStartsOn?: 0 | 1;
  className?: string;
  emptyDayText?: string;
}

function parseLocalDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, delta: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1);
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function buildMonthGrid(monthDate: Date, weekStartsOn: 0 | 1): Date[] {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const count = new Date(year, month + 1, 0).getDate();
  const leading = (new Date(year, month, 1).getDay() - weekStartsOn + 7) % 7;
  const length = Math.ceil((leading + count) / 7) * 7;
  return Array.from({ length }, (_, i) => new Date(year, month, i + 1 - leading));
}

function weekdayNames(weekStartsOn: 0 | 1): string[] {
  const base = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return [...base.slice(weekStartsOn), ...base.slice(0, weekStartsOn)];
}

const TONE_CHIP_CLASS: Record<EventTone, string> = {
  accent: "bg-primary-soft text-primary",
  success: "bg-primary-soft text-primary",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive-soft text-destructive",
  info: "bg-edit-soft text-edit",
  neutral: "bg-secondary text-secondary-foreground",
};

const TONE_DOT_CLASS: Record<EventTone, string> = {
  accent: "bg-primary",
  success: "bg-primary",
  warning: "bg-warning",
  danger: "bg-destructive",
  info: "bg-edit",
  neutral: "bg-muted-foreground",
};

export function EventCalendar({
  events,
  initialDateKey,
  weekStartsOn = 1,
  className,
  emptyDayText = "No classes, tests, or events scheduled for this day.",
}: EventCalendarProps) {
  const initialDate = React.useMemo(() => {
    if (initialDateKey && /^\d{4}-\d{2}-\d{2}$/.test(initialDateKey)) {
      return parseLocalDateKey(initialDateKey);
    }
    return new Date();
  }, [initialDateKey]);

  const [todayDate] = React.useState<Date>(() => initialDate);
  const [visibleMonth, setVisibleMonth] = React.useState<Date>(() =>
    startOfMonth(initialDate)
  );
  const [selected, setSelected] = React.useState<Date>(() => initialDate);

  const days = React.useMemo(() => buildMonthGrid(visibleMonth, weekStartsOn), [visibleMonth, weekStartsOn]);
  const nextMonth = addMonths(visibleMonth, 1);
  const todayKey = toDateKey(todayDate);
  const weekdays = React.useMemo(() => weekdayNames(weekStartsOn), [weekStartsOn]);

  const list = useListFilters(events, "events", event =>
    [event.title, event.description, event.time, event.dateKey].join(" "), {
      types: event => event.category ?? "Event",
    });
  const grouped = React.useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of list.items) {
      const keys = event.weekday == null
        ? [event.dateKey]
        : days.filter(day => day.getDay() === event.weekday).map(toDateKey);
      for (const key of keys) {
        if (!key) continue;
        const group = map.get(key);
        if (group) group.push(event);
        else map.set(key, [event]);
      }
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          (a.time ?? "").localeCompare(b.time ?? "") ||
          a.title.localeCompare(b.title)
      );
    }
    return map;
  }, [list.items, days]);

  const monthLabel = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
  }).format(visibleMonth);

  const dayHeading = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(selected);

  const selectedEvents = grouped.get(toDateKey(selected)) ?? [];

  return (
    <section
      className={cn(
        "rounded-[24px] border border-border bg-card p-4 sm:p-6 shadow-xs",
        className
      )}
      aria-label="Schedule calendar"
    >
      <div className="mb-4">{list.controls}</div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ActionButton
            type="button"
            intent="neutral"
            iconOnly
            aria-label="Previous month"
            onClick={() => { const month = addMonths(visibleMonth, -1); setVisibleMonth(month); setSelected(month); }}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </ActionButton>
          <h2 className="min-w-36 text-center text-[1.25rem] font-bold text-foreground sm:text-[1.375rem]">
            {monthLabel}
          </h2>
          <ActionButton
            type="button"
            intent="neutral"
            iconOnly
            aria-label="Next month"
            onClick={() => { const month = addMonths(visibleMonth, 1); setVisibleMonth(month); setSelected(month); }}
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </ActionButton>
        </div>

        <ActionButton
          type="button"
          intent="neutral"
          onClick={() => {
            setVisibleMonth(startOfMonth(todayDate));
            setSelected(todayDate);
          }}
        >
          Today
        </ActionButton>
      </div>

      {/* Responsive layout: month grid + read-only selected-day panel */}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2 min-w-0">
          <div className="mb-2 grid grid-cols-7 gap-1 text-center">
            {weekdays.map((day) => (
              <span
                key={day}
                className="py-1 text-sm font-semibold text-muted-foreground"
              >
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {days.map((date) => {
              const key = toDateKey(date);
              const dayEvents = grouped.get(key) ?? [];
              const isPast = key < todayKey;
              const isSelected = isSameDay(date, selected);
              const isToday = isSameDay(date, todayDate);
              const visibleChips = dayEvents.slice(0, 2);
              const extraCount = dayEvents.length - visibleChips.length;

              return (
                <button
                  key={key}
                  type="button"
                  aria-current={isToday ? "date" : undefined}
                  aria-pressed={isSelected}
                  aria-label={`${date.toDateString()}${
                    dayEvents.length
                      ? `, ${dayEvents.length} item${dayEvents.length === 1 ? "" : "s"}`
                      : ""
                  }`}
                  onClick={() => {
                    setSelected(date);
                    if (date < visibleMonth || date >= nextMonth) setVisibleMonth(startOfMonth(date));
                  }}
                  className={cn(
                    "flex min-h-14 sm:min-h-22 flex-col items-center sm:items-stretch gap-1 rounded-2xl border p-1.5 sm:p-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                    isToday
                      ? "border-primary bg-primary text-primary-foreground hover:bg-primary-hover"
                      : isPast || date < visibleMonth
                        ? "border-calendar-past-border bg-calendar-past text-foreground hover:bg-calendar-past-border"
                        : date >= nextMonth
                          ? "border-primary/25 bg-primary-soft text-primary-hover hover:bg-primary/15"
                          : "border-border bg-card text-foreground hover:bg-secondary/60",
                    isSelected && "border-primary ring-2 ring-primary/35"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-7 items-center justify-center rounded-full text-sm font-semibold",
                      isToday && "bg-primary-foreground text-primary-hover",
                      isSelected && !isToday && "bg-foreground text-card"
                    )}
                  >
                    {date.getDate()}
                  </span>

                  {/* Mobile dots */}
                  {dayEvents.length > 0 && (
                    <span className="flex flex-wrap justify-center gap-1 sm:hidden">
                      {dayEvents.slice(0, 3).map((entry) => (
                        <span
                          key={entry.id}
                          className={cn(
                            "size-1.5 rounded-full",
                            TONE_DOT_CLASS[entry.tone ?? "accent"],
                            isToday && "ring-1 ring-primary-foreground"
                          )}
                        />
                      ))}
                    </span>
                  )}

                  {/* Tablet / Desktop compact chips */}
                  <span className="hidden sm:flex flex-col gap-0.5 overflow-hidden">
                    {visibleChips.map((entry) => (
                      <span
                        key={entry.id}
                        className={cn(
                          "truncate rounded-full px-2 py-0.5 text-xs font-semibold",
                          TONE_CHIP_CLASS[entry.tone ?? "accent"]
                        )}
                      >
                        {entry.time ? `${entry.time} ` : ""}
                        {entry.title}
                      </span>
                    ))}
                    {extraCount > 0 && (
                      <span className="px-1 text-xs font-medium">
                        +{extraCount} more
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Read-only daily agenda panel (NO add/edit forms) */}
        <aside
          className="flex flex-col rounded-[20px] border border-border bg-background p-4"
          aria-label={dayHeading}
        >
          <header className="border-b border-border pb-3">
            <h3 className="text-[1.125rem] font-bold text-foreground">{dayHeading}</h3>
            <p className="text-sm text-muted-foreground">
              {selectedEvents.length === 0
                ? "Nothing scheduled"
                : `${selectedEvents.length} scheduled item${
                    selectedEvents.length === 1 ? "" : "s"
                  }`}
            </p>
          </header>

          {selectedEvents.length === 0 ? (
            <p className="py-6 text-base text-muted-foreground">{emptyDayText}</p>
          ) : (
            <ul className="mt-3 space-y-2.5 overflow-y-auto max-h-96 pr-1">
              {selectedEvents.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-2xl border border-border bg-card p-3.5"
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-2 size-2.5 shrink-0 rounded-full",
                        TONE_DOT_CLASS[entry.tone ?? "accent"],
                      )}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        {entry.time && <span className="font-semibold text-foreground">{entry.time}</span>}
                        {entry.category && (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-xs font-semibold",
                              TONE_CHIP_CLASS[entry.tone ?? "accent"]
                            )}
                          >
                            {entry.category}
                          </span>
                        )}
                      </div>
                      <p className="text-base font-semibold text-foreground break-words">
                        {entry.title}
                      </p>
                      {entry.description && (
                        <p className="text-sm text-muted-foreground break-words">
                          {entry.description}
                        </p>
                      )}
                      {entry.href && (
                        <div className="pt-2">
                          <Link
                            href={entry.weekday != null && entry.href.startsWith("/attendance?") ? entry.href + "&date=" + toDateKey(selected) : entry.href}
                            className="text-sm font-semibold text-primary hover:underline"
                          >
                            Open →
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </section>
  );
}
