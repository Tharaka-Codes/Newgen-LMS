import type { ReactNode } from "react";
import Link from "next/link";

export const studentPanel = "min-w-0 rounded-2xl border bg-background p-4 sm:p-6";
export const studentInput = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground";
export const studentButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50";

export function StudentPageTitle({ children }: { children: ReactNode }) {
  return <h1 className="mb-5 text-[1.75rem] leading-tight font-bold tracking-tight break-words sm:mb-7 sm:text-4xl">{children}</h1>;
}

export function StudentLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-10 items-center rounded-lg text-sm font-semibold text-primary hover:underline">
      {children}
    </Link>
  );
}

export function StudentStatus({ text, retry }: { text: string; retry?: () => void }) {
  return (
    <div className="space-y-1 text-sm text-muted-foreground" role={retry ? "alert" : "status"}>
      <p>{text}</p>
      {retry && <button type="button" onClick={retry} className="min-h-11 rounded-lg text-sm font-semibold text-primary hover:underline">Try again</button>}
    </div>
  );
}

export function studentDate(value?: string) {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}
