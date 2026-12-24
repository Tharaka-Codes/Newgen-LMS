import { cn } from "@/lib/utils";

const labels: Record<string, string> = {
  mcq_quiz: "Quiz",
  important: "Pinned",
  weak: "Needs help",
  medium: "On track",
  excellent: "Doing well",
  waiting_marks: "Waiting for marks",
};

export function CardTypeFlag({ type }: { type: string }) {
  const key = type.toLowerCase().trim();
  const tone = ["active", "excellent", "completed", "evaluated"].includes(key)
    ? "bg-success-surface text-success"
    : ["paused", "important", "weak", "waiting_marks"].includes(key)
      ? "bg-warm-surface text-warm"
      : "bg-secondary text-secondary-foreground";

  return (
    <span className={cn("inline-flex shrink-0 rounded-lg px-2 py-1 text-xs font-medium first-letter:capitalize", tone)}>
      {labels[key] || key.replace(/_/g, " ")}
    </span>
  );
}
