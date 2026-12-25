"use client";

import * as React from "react";
import Image from "next/image";
import { AlertCircle } from "lucide-react";
import { ActionButton } from "./ActionButton";

export function EmptyState({
  title,
  description,
  imageSrc,
  imageAlt = "",
  action,
}: {
  title: string;
  description?: string;
  imageSrc?: string;
  imageAlt?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[20px] border border-dashed border-border bg-card px-6 py-10 text-center">
      {imageSrc && (
        <div className="mb-4 w-36 h-36 relative">
          <Image
            src={imageSrc}
            alt={imageAlt}
            fill
            sizes="144px"
            className="object-contain illustration-blend"
          />
        </div>
      )}
      <h2 className="text-[1.375rem] font-semibold text-foreground">{title}</h2>
      {description && (
        <p className="mt-1.5 max-w-md text-base text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message = "We could not load this information. Please try again.",
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-[20px] border border-destructive/30 bg-destructive-soft px-6 py-10 text-center"
    >
      <AlertCircle className="mb-3 size-8 text-destructive" aria-hidden="true" />
      <h2 className="text-[1.25rem] font-semibold text-foreground">{title}</h2>
      <p className="mt-1 max-w-md text-base text-muted-foreground">{message}</p>
      {onRetry && (
        <div className="mt-5">
          <ActionButton intent="neutral" onClick={onRetry}>
            Try again
          </ActionButton>
        </div>
      )}
    </div>
  );
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-36 animate-pulse rounded-[20px] border border-border bg-card p-5"
        >
          <div className="h-5 w-2/3 rounded-full bg-muted" />
          <div className="mt-3 h-4 w-1/2 rounded-full bg-muted" />
          <div className="mt-6 h-10 w-24 rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}
