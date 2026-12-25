"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Icon-free record card per §8:
 * Title first, 1–2 useful context lines, optional key value/status,
 * then a bottom-aligned text-only action footer separated by a subtle divider.
 */
export function DataCard({
  title,
  meta,
  highlight,
  status,
  actions,
  className,
  children,
}: {
  title: string;
  meta?: React.ReactNode;
  highlight?: React.ReactNode;
  status?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <article
      className={cn(
        "flex flex-col rounded-[20px] border border-border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm",
        className
      )}
    >
      <div className="flex flex-col gap-1.5">
        <h3 className="text-[1.25rem] font-semibold leading-snug text-foreground break-words">
          {title}
        </h3>
        {meta && (
          <div className="text-base leading-relaxed text-muted-foreground break-words">
            {meta}
          </div>
        )}
        {(highlight || status) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-base font-medium text-foreground">
            {highlight}
            {status}
          </div>
        )}
        {children}
      </div>
      {actions && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {actions}
        </div>
      )}
    </article>
  );
}

export function StatusText({
  tone = "neutral",
  children,
}: {
  tone?: "success" | "warning" | "danger" | "info" | "neutral";
  children: React.ReactNode;
}) {
  const styles: Record<string, string> = {
    success: "bg-primary-soft text-primary",
    warning: "bg-warning-soft text-warning",
    danger: "bg-destructive-soft text-destructive",
    info: "bg-edit-soft text-edit",
    neutral: "bg-secondary text-secondary-foreground",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold",
        styles[tone]
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {subtitle && (
          <p className="text-base font-medium text-muted-foreground truncate">{subtitle}</p>
        )}
        <h1 className="text-[1.75rem] font-bold tracking-tight text-foreground sm:text-[2rem] break-words">
          {title}
        </h1>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
    </header>
  );
}
