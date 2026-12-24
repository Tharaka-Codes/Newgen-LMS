import * as React from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: LucideIcon;
  trend?: {
    value: string;
    positive: boolean;
  };
  className?: string;
}

export function StatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  trend,
  className,
}: StatCardProps) {
  return (
    <Card
      className={cn(
        "rounded-2xl p-5 sm:p-6 flex flex-col justify-between border-border bg-card shadow-xs transition-colors",
        className
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm md:text-base font-semibold text-muted-foreground uppercase tracking-wider">{label}</span>
        {Icon && (
          <Icon aria-hidden="true" className="size-5 shrink-0 text-primary" />
        )}
      </div>
      <div className="mt-4 space-y-1">
        <div className="text-3xl md:text-4xl font-extrabold tracking-tight text-foreground tabular-nums">
          {value}
        </div>
        {subtitle && (
          <p className="text-sm text-muted-foreground font-medium">{subtitle}</p>
        )}
        {trend && (
          <p className="text-sm text-success font-semibold flex items-center gap-1">
            {trend.value}
          </p>
        )}
      </div>
    </Card>
  );
}
