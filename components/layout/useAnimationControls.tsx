"use client";

import { useContext, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { ActionButton } from "@/components/shared/ActionButton";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { AnimationContext } from "./Providers";
import type { ShellUser } from "./WorkspaceShell";

export function useAnimationControls(user: ShellUser) {
  const animation = useContext(AnimationContext);
  const [enabled, setEnabled] = useState(user.animationEnabled);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [reduced, setReduced] = useState(false);
  const key = "newgen:animation-prompt:" + user.userId;

  useEffect(() => {
    if (!animation) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    const timer = window.setTimeout(() => {
      try {
        setOpen(localStorage.getItem(key) !== user.loginMarker);
      } catch {
        setOpen(true);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      media.removeEventListener("change", sync);
    };
  }, [animation, key, user.loginMarker]);

  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem(key, user.loginMarker);
    } catch {
      // The account preference still works when browser storage is disabled.
    }
  }

  async function choose(next: boolean) {
    if (saving) return;
    dismiss();
    if (enabled === next) return;
    setEnabled(next);
    setSaving(true);
    try {
      const response = await fetch("/api/v1/profile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seasonalAnimation: next }),
      });
      if (!response.ok) throw new Error();
      toast.success(next ? "Animation on" : "Animation off");
    } catch {
      setEnabled(enabled);
      toast.error("Could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!animation) return {};
  return {
    overlay: enabled && animation,
    toggle: (
      <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5" title="New Year animation">
        <Sparkles aria-hidden className="size-5 text-primary" />
        <Switch aria-label="New Year animation" checked={enabled} disabled={saving} onCheckedChange={choose} />
      </label>
    ),
    prompt: (
      <Dialog open={open} onOpenChange={value => { if (!value) dismiss(); }}>
        <DialogContent showCloseButton={false} className="top-auto bottom-[max(1rem,env(safe-area-inset-bottom))] translate-y-0 gap-3 rounded-3xl p-5 sm:max-w-sm">
          <DialogTitle>Show the New Year animation?</DialogTitle>
          <DialogDescription className="text-base">
            {reduced ? "Your device pauses motion. Choose your preference." :
              enabled ? "The plane and fireworks are on." : "The plane and fireworks are off."}
          </DialogDescription>
          <div className="grid grid-cols-2 gap-3">
            <ActionButton onClick={() => choose(false)}>{enabled ? "Turn off" : "Keep off"}</ActionButton>
            <ActionButton intent="primary" onClick={() => choose(true)}>{enabled ? "Keep on" : "Turn on"}</ActionButton>
          </div>
        </DialogContent>
      </Dialog>
    ),
  };
}
