import { Cup } from "@/components/shared/StudyCup";
import { useState } from "react";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { studyGoalSchema } from "@/core/schemas";
import { duration, trophies, trophyHistory } from "@/lib/study-progress";
import { FormSheet } from "@/components/shared/FormSheet";
import { TextField } from "@/components/shared/TextField";
import { ActionButton } from "@/components/shared/ActionButton";

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function DailyGoal({ goal, progress, onSaved }: {
  goal: number | null;
  progress: { minutes: number; streak: number };
  onSaved: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(studyGoalSchema),
  });
  const save = handleSubmit(async values => {
    try {
      const response = await fetch("/api/v1/self-studies", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      if (!response.ok) throw new Error();
      await onSaved();
      setOpen(false);
      toast.success("Daily goal saved");
    } catch {
      toast.error("Could not save your goal. Try again.");
    }
  });
  const percent = goal ? Math.min(100, Math.floor(progress.minutes * 100 / goal)) : 0;
  return (
    <section className="rounded-3xl border border-primary/20 bg-primary-soft p-5 sm:px-7">
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1 space-y-2">
          <p className="text-sm font-semibold text-primary">Today · All courses</p>
          <h2 className="text-xl font-bold sm:text-2xl">
            {!goal ? "Set your own study goal" : progress.minutes >= goal ? "Goal reached! Great work."
              : duration(goal - progress.minutes) + " to reach your goal"}
          </h2>
          <p>{duration(progress.minutes)} studied{goal ? " of " + duration(goal) : ""}</p>
          {goal && <div className="flex items-center gap-3">
            <div role="progressbar" aria-label="Daily study goal" aria-valuemax={goal}
              aria-valuenow={Math.min(progress.minutes, goal)} aria-valuetext={percent + "%"}
              className="h-3 flex-1 overflow-hidden rounded-full bg-primary/15">
              <div className="h-full rounded-full bg-primary motion-safe:transition-all"
                style={{ width: Math.min(100, progress.minutes * 100 / goal) + "%" }} />
            </div>
            <strong className="text-primary">{percent}%</strong>
          </div>}
          <div className="flex flex-wrap items-center gap-3">
            <ActionButton intent={goal ? "edit" : "primary"} onClick={() => {
              reset({ hours: Math.floor((goal ?? 0) / 60), minutes: (goal ?? 0) % 60 });
              setOpen(true);
            }}>{goal ? "Edit goal" : "Set goal"}</ActionButton>
            {progress.streak > 0 && <span className="text-sm font-semibold">{progress.streak}-day streak</span>}
          </div>
        </div>
        <Image src="/images/lms/study-owl.webp" width={150} height={150} alt=""
          className="w-20 shrink-0 sm:mx-4 sm:w-36" />
      </div>
      <FormSheet open={open} onOpenChange={setOpen} title="Daily goal"
        description="How long do you want to study each day?"
        footer={<ActionButton form="daily-goal" type="submit" intent={goal ? "edit" : "primary"} loading={isSubmitting}>Save goal</ActionButton>}>
        <form id="daily-goal" className="grid grid-cols-2 gap-4" onSubmit={save}>
          <TextField id="hours" label="Hours" type="number" min={0} max={24} required
            {...register("hours", { valueAsNumber: true })} error={errors.hours?.message} />
          <TextField id="goal-minutes" label="Minutes" type="number" min={0} max={59} required
            {...register("minutes", { valueAsNumber: true })} error={errors.minutes?.message} />
        </form>
      </FormSheet>
    </section>
  );
}

export function TrophyShelf({ entries, today }: { entries: { day: string; minutes: number }[]; today: string }) {
  const [selected, setSelected] = useState<string>();
  const awards = trophyHistory(entries);
  const current = awards.find(a => a.metal === selected);
  const minutes = entries.reduce((sum, e) => e.day === today ? sum + e.minutes : sum, 0);
  const next = awards.find(a => a.target > minutes);
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">My trophies</h2>
      <p className="text-muted-foreground">{next ? duration(next.target - minutes) + " more for " + next.name + " today." : "You earned all four trophies today!"}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {awards.map(({ name, metal, earned, target }) => (
          <button key={metal} onClick={() => setSelected(metal)} aria-haspopup="dialog"
            className="group flex flex-col items-center rounded-3xl border bg-card px-2 py-4 text-center hover:border-primary focus-visible:ring-2 focus-visible:ring-primary">
            <span className="size-20 sm:size-24 motion-safe:transition-transform motion-safe:group-hover:scale-110"><Cup metal={metal} /></span>
            <strong className="mt-2 text-lg">{name}</strong>
            <span className="font-medium text-primary">{earned.length ? earned.length + (earned.length === 1 ? " day" : " days") : duration(target) + " to earn"}</span>
            <span className="text-sm text-muted-foreground">{earned.length ? earned[0].day === today ? "Earned today" : date.format(new Date(earned[0].day)) : "Not earned yet"}</span>
          </button>
        ))}
      </div>
      <FormSheet open={!!current} onOpenChange={show => { if (!show) setSelected(undefined); }} title={current?.name ?? "Trophy"}>
        {current && <div className="space-y-4">
          <div className="mx-auto size-36"><Cup metal={current.metal} /></div>
          <p className="text-center">Study {duration(current.target)} in a day to earn this trophy.</p>
          <h3 className="font-bold">Days earned · {current.earned.length}</h3>
          {!current.earned.length && <p>{duration(current.target - minutes)} more to go today.</p>}
          <ul className="divide-y">{current.earned.map(entry =>
            <li key={entry.day} className="flex justify-between py-3"><time dateTime={entry.day}>{date.format(new Date(entry.day))}</time><strong>{duration(entry.minutes)}</strong></li>)}</ul>
        </div>}
      </FormSheet>
    </section>
  );
}

export function TrophyGuide() {
  return (
    <section className="space-y-3 rounded-3xl border bg-card p-5">
      <h2 className="text-xl font-semibold">How to earn trophies</h2>
      <p>Study time adds up across all courses. Earn each trophy once a day.</p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {trophies.map(t => <li key={t.metal} className="flex items-center gap-3">
          <span className="size-12 shrink-0"><Cup metal={t.metal} /></span>
          <span><strong>{t.name}</strong> · {duration(t.target)}</span>
        </li>)}
      </ul>
    </section>
  );
}
