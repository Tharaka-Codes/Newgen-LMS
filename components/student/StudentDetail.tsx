"use client";

import type { ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";

export function StudentDetail({
  title, description, open, onOpenChange, children,
}: {
  title: string;
  description?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-3xl border bg-background px-5 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[min(34rem,calc(100%_-_2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:p-7">
          <Dialog.Close aria-label="Close" className="absolute top-4 right-4 grid size-11 place-items-center rounded-xl bg-card text-muted-foreground hover:bg-secondary">
            <X aria-hidden="true" className="size-5" />
          </Dialog.Close>
          <Dialog.Title className="pr-12 text-xl font-bold break-words sm:text-2xl">{title}</Dialog.Title>
          {description && <Dialog.Description className="mt-1 pr-10 text-sm break-words text-muted-foreground">{description}</Dialog.Description>}
          <div className="mt-5">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
