"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Slot } from "radix-ui";

/**
 * Single uniform pill button contract for Newgen LMS:
 * - rounded-full
 * - min-h-12 (48px), expands gracefully at high zoom
 * - px-4 (16px horizontal padding)
 * - text-[17px] semibold
 * - Green primary, Blue edit, Red destructive, Neutral secondary
 */
const actionButtonVariants = cva(
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border px-4 py-2 text-[1.0625rem] font-semibold leading-snug transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      intent: {
        primary:
          "border-transparent bg-primary text-primary-foreground hover:bg-primary-hover",
        edit:
          "border-transparent bg-edit text-edit-foreground hover:bg-edit-hover",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive-hover",
        neutral:
          "border-border bg-card text-foreground hover:bg-secondary",
        ghost:
          "border-transparent bg-transparent text-foreground hover:bg-secondary",
      },
      iconOnly: {
        true: "size-12 min-w-12 px-0",
        false: "",
      },
      fullWidth: {
        true: "w-full",
        false: "",
      },
    },
    defaultVariants: {
      intent: "neutral",
      iconOnly: false,
      fullWidth: false,
    },
  }
);

export interface ActionButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof actionButtonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const ActionButton = React.forwardRef<HTMLButtonElement, ActionButtonProps>(
  (
    {
      className,
      intent,
      iconOnly,
      fullWidth,
      asChild = false,
      loading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const Comp = asChild ? Slot.Root : "button";
    return (
      <Comp
        ref={ref}
        className={cn(actionButtonVariants({ intent, iconOnly, fullWidth }), className)}
        disabled={disabled || loading}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Loader2 className="size-5 animate-spin shrink-0" aria-hidden="true" />}
            {children}
          </>
        )}
      </Comp>
    );
  }
);
ActionButton.displayName = "ActionButton";
