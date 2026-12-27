"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { DailyGoal, TrophyShelf, TrophyGuide } from "./rewards";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { studyRange, studyPoints, dailyProgress, duration, fullDuration, type Period } from "@/lib/study-progress";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { studySchema } from "@/core/schemas";
import { ActionButton } from "@/components/shared/ActionButton";
import { PageHeader } from "@/components/shared/DataCard";
import { ConfirmAction, FormSheet } from "@/components/shared/FormSheet";
import { TextField } from "@/components/shared/TextField";
import { ErrorState, LoadingState } from "@/components/shared/StateBlocks";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Input = z.infer<typeof studySchema>;
type Entry = Input & { _id: string };
const url = "/api/v1/self-studies";
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });


const monthDate = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default function SelfStudies() {
  const [period, setPeriod] = useState<Period>("Week");
  const [chosen, setChosen] = useState("");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [remove, setRemove] = useState<Entry>();
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(10);
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Input>({ resolver: zodResolver(studySchema) });
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["self-studies"],
    queryFn: async () => {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load sessions.");
      return (await response.json()).data as { today: string; goal: number | null; entries: Entry[] };
    },
    gcTime: 0,
  });
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  if (!query.data) return <LoadingState />;
  const { entries, today, goal } = query.data;
  const courses = [...new Set(entries.map(row => row.course))].sort();
  const active = courses.includes(filter) ? filter : "";
  const anchor = chosen || today;
  const range = studyRange(anchor, period);
  const caption = period === "Month" ? monthDate.format(new Date(anchor))
    : period === "Day" ? longDate.format(new Date(anchor))
      : shortDate.format(new Date(range.start)) + " – " + longDate.format(new Date(range.end));
  const rows = entries.filter(row => (!active || row.course === active) && row.day >= range.start && row.day <= range.end);
  const points = studyPoints(range, rows, today);
  const minutes = rows.reduce((sum, row) => sum + row.minutes, 0);
  const count = new Set(rows.map(row => row.day)).size;
  const progress = dailyProgress(today, entries);

  function jump(day: string) {
    setChosen(day === today ? "" : day);
    setLimit(10);
  }

  function open(row?: Entry) {
    reset({ course: row?.course ?? active, day: row?.day ?? (period === "Day" ? anchor : today), minutes: row?.minutes ?? Math.min(goal ?? 15, 60), note: row?.note ?? "" });
    setEditing(row?._id ?? "");
  }

  async function refreshStudyData() {
    await client.invalidateQueries({ queryKey: ["self-studies"] });
  }

  async function save(data?: Input) {
    setBusy(true);
    try {
      const result = await fetch(url, {
        method: !data ? "DELETE" : editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data ? { ...data, id: editing || undefined } : { id: remove?._id }),
      });
      if (!result.ok) throw new Error((await result.json()).error?.message || "Please try again.");
      setEditing(null);
      setRemove(undefined);
      if (data) jump(data.day);
      if (active && data) setFilter(data.course);
      await refreshStudyData();
      toast.success(data ? "Session saved" : "Session deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Self studies" action={<ActionButton intent="primary" onClick={() => open()}>Add session</ActionButton>} />
      <DailyGoal goal={goal} progress={progress} onSaved={refreshStudyData} />
      <TrophyShelf entries={entries} today={today} />
      <section className="min-w-0 space-y-4 rounded-3xl border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Time period" className="flex w-full rounded-full bg-muted p-1 sm:w-auto">
            {(["Day", "Week", "Month"] as const).map(value =>
              <ActionButton key={value} intent={period === value ? "primary" : "ghost"} aria-pressed={period === value}
                className="flex-1 px-2 sm:px-5" onClick={() => { setPeriod(value); setLimit(10); }}>{value}</ActionButton>)}
          </div>
          {courses.length > 0 && <Select value={active || " "} onValueChange={value => { setFilter(value.trim()); setLimit(10); }}>
            <SelectTrigger aria-label="Filter by course" className="w-full min-w-0 sm:w-60"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value=" ">All courses</SelectItem>
              {courses.map(course => <SelectItem key={course} value={course}>{course}</SelectItem>)}
            </SelectContent>
          </Select>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex w-full items-center justify-between gap-1 sm:w-auto sm:gap-3">
            <ActionButton iconOnly aria-label={"Previous " + period.toLowerCase()} onClick={() => jump(range.previous)}><ChevronLeft /></ActionButton>
            <label className="relative flex min-h-12 min-w-0 cursor-pointer items-center justify-center text-center font-semibold focus-within:ring-2 focus-within:ring-ring">
              <CalendarDays className="mr-1 inline size-4" aria-hidden />{caption}
              <input className="absolute inset-0 h-full w-full cursor-pointer opacity-0" type="date" aria-label="Choose date"
                value={anchor} max={today} onClick={e => e.currentTarget.showPicker?.()}
                onChange={e => { if (e.target.value && e.target.value <= today) jump(e.target.value); }} />
            </label>
            <ActionButton iconOnly aria-label={"Next " + period.toLowerCase()} disabled={range.next > today}
              onClick={() => jump(range.next)}><ChevronRight /></ActionButton>
          </div>
          {range.end < today && <ActionButton intent="ghost" onClick={() => jump(today)}>Today</ActionButton>}
        </div>
        <div aria-live="polite">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <strong className="text-3xl font-bold">{duration(minutes)}</strong>
            {minutes >= 60 && <span className="text-muted-foreground">{minutes} min</span>}
          </p>
          <p className="text-muted-foreground">{rows.length} {rows.length === 1 ? "session" : "sessions"}
            {period === "Day" ? " · Total after each session" : " · " + count + (count === 1 ? " study day" : " study days")}</p>
        </div>
        {rows.length > 0 && <div className="h-52 min-w-0 sm:h-60" role="img"
          aria-label={points.filter(d => d.minutes !== null).map(d => d.label + " " + duration(d.minutes ?? 0)).join(", ")}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 12, right: 22, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="studyFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.34} />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
              <XAxis dataKey="label" tickLine={false} minTickGap={10} fontSize={13} tickMargin={8} stroke="var(--muted-foreground)" />
              <YAxis width={68} allowDecimals={false} tickFormatter={value => duration(value).replace(" hr", "h").replace(" min", "m")} fontSize={12} stroke="var(--muted-foreground)" axisLine={false} tickLine={false} />
              <Tooltip formatter={value => [fullDuration(Number(value)), "Study time"]}
                contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: 16 }} />
              <Area type="monotone" dataKey="minutes" stroke="var(--primary)" fill="url(#studyFill)" strokeWidth={3}
                dot={{ r: period === "Month" ? 2 : 4, fill: "var(--card)" }} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>}
      </section>
      <h2 className="text-xl font-semibold">My sessions</h2>
      {!rows.length && <p>{entries.length ? "No sessions here. Try another date or course." : "Add your first session to track your progress."}</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.slice(0, limit).map(row => (
          <article key={row._id} className="flex min-w-0 flex-col gap-2 rounded-3xl border bg-card p-5 wrap-anywhere">
            <h3 className="text-lg font-semibold">{row.course}</h3>
            <p>{shortDate.format(new Date(row.day))} {row.day.slice(0, 4)} · {fullDuration(row.minutes)}</p>
            <p className="text-muted-foreground">{row.note}</p>
            <footer className="mt-auto flex flex-wrap gap-2 border-t pt-3">
              <ActionButton intent="edit" onClick={() => open(row)}>Edit</ActionButton>
              <ActionButton intent="destructive" onClick={() => setRemove(row)}>Delete</ActionButton>
            </footer>
          </article>
        ))}
      </div>
      {rows.length > limit && <ActionButton intent="neutral" onClick={() => setLimit(limit + 10)}>Show more</ActionButton>}
      <TrophyGuide />
      <FormSheet open={editing !== null} onOpenChange={value => { if (!value && !busy) setEditing(null); }}
        title={editing ? "Edit session" : "Add session"}
        footer={<ActionButton intent={editing ? "edit" : "primary"} type="submit" form="session" loading={busy}>Save</ActionButton>}>
        <form id="session" className="space-y-4" onSubmit={handleSubmit(values => save(values))}>
          <TextField id="course" label="Subject" required list="courses" {...register("course")} error={errors.course?.message} />
          <datalist id="courses">{courses.map(course => <option key={course} value={course} />)}</datalist>
          <TextField id="day" label="Date" type="date" required max={today} {...register("day")} error={errors.day?.message} />
          <TextField id="minutes" label="Minutes" required type="number" min={1} max={1440} {...register("minutes", { valueAsNumber: true })} error={errors.minutes?.message} />
          <TextField id="note" label="What did you learn? (optional)" maxLength={240} {...register("note")} error={errors.note?.message} />
        </form>
      </FormSheet>
      <ConfirmAction open={!!remove} onOpenChange={value => { if (!value && !busy) setRemove(undefined); }}
        title="Delete session?" description={"Remove this session for " + remove?.course + "?"} loading={busy} onConfirm={() => save()} />
    </div>
  );
}
