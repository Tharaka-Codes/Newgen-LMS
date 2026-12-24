"use client";

import * as React from "react";
import Link from "next/link";
import { LucideIcon, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AdminTileItem {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  badge?: string;
  href?: string;
  tone?: 1 | 2 | 3;
}

export function AdminAssetTiles({
  items,
  columns = 3,
  className,
}: {
  items: AdminTileItem[];
  columns?: 2 | 3 | 4;
  className?: string;
}) {
  if (!items.length) return null;
  const grid = columns === 4 ? "sm:grid-cols-4" : columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3";
  return (
    <div className={cn("grid grid-cols-2 gap-2.5", grid, className)}>
      {items.map(({ label, value, href }) => {
        const inner = (
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold break-words tabular-nums sm:text-xl">{value}</p>
            <p className="text-xs break-words text-muted-foreground">{label}</p>
          </div>
        );
        return href
          ? <Link key={label} href={href} className="flex min-w-0 items-start rounded-xl border bg-secondary p-3 hover:bg-accent sm:p-4">{inner}</Link>
          : <div key={label} className="flex min-w-0 items-start rounded-xl border bg-card p-3 sm:p-4">{inner}</div>;
      })}
    </div>
  );
}

export function AdminSurface({
  children,
  tinted = false,
  className,
}: {
  children: React.ReactNode;
  tinted?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-2xl border",
        tinted ? "bg-[var(--admin-surface)]" : "bg-[var(--admin-canvas)]",
        className
      )}
    >
      {children}
    </div>
  );
}

/**
 * Minimal section heading matching reference ("Portfolio", "Your Assets").
 */
export function AdminSectionHeader({
  title,
  action,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-center justify-between gap-3", className)}>
      <h2 className="text-base font-semibold text-foreground sm:text-lg">{title}</h2>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}

/**
 * Single minimal row toolbar: Search pill + compact filters + primary action(s).
 */
export function AdminToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search",
  filters,
  actions,
  className,
}: {
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between",
        className
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
        {onSearchChange !== undefined && (
          <div className="relative w-full sm:w-64">
            <Search className="size-4 text-[var(--muted-foreground)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label={searchPlaceholder}
              value={searchValue || ""}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="min-h-11 w-full rounded-xl border border-input bg-background pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground"
            />
          </div>
        )}
        {filters}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * Crisp pill filter select matching the minimal "24h v" / "Top gainers v" dropdowns in reference.
 */
export function AdminFilterSelect({
  value,
  onChange,
  children,
  className,
}: {
  value: string;
  onChange: (val: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "min-h-11 max-w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground cursor-pointer",
        className
      )}
    >
      {children}
    </select>
  );
}

/**
 * Minimal semantic pill tag constrained strictly to globals.css palette.
 */
export function AdminStatusPill({
  label,
  tone = "primary",
  className,
}: {
  label: string;
  tone?: "primary" | "neutral" | "danger" | "sky";
  className?: string;
}) {
  const styles =
    tone === "danger"
      ? "bg-destructive/10 text-destructive border-destructive/20"
      : tone === "neutral"
        ? "bg-[var(--muted)] text-[var(--muted-foreground)] border-[var(--admin-border)]"
        : tone === "sky"
          ? "bg-[var(--accent)] text-[var(--primary)] border-[var(--admin-border)]"
          : "bg-[var(--secondary)] text-[var(--primary)] border-[var(--admin-border)]";

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize border",
        styles,
        className
      )}
    >
      {label}
    </span>
  );
}
