"use client";

import * as React from "react";
import { Snowflake, X, Wind } from "lucide-react";
import { cn } from "@/lib/utils";

const SNOW_PREF_KEY = "newgen_christmas_snow_v1";
const PROMPT_DISMISSED_KEY = "newgen_christmas_prompt_dismissed_v1";
const SNOW_CHANGE_EVENT = "newgen:christmas-snow-change";

/**
 * Developer switch: set to `false` (or remove `<ChristmasAnimation />` from `app/layout.tsx`)
 * to disable the seasonal snowfall module across the entire application immediately.
 */
export const CHRISTMAS_FEATURE_ACTIVE = true;

type SnowPrefSnapshot = {
  hydrated: boolean;
  enabled: boolean;
  hasPreference: boolean;
  promptVisible: boolean;
};

const SERVER_SNAPSHOT: SnowPrefSnapshot = {
  hydrated: false,
  enabled: false,
  hasPreference: false,
  promptVisible: false,
};

let cachedClientSnapshot: SnowPrefSnapshot | null = null;

function readClientSnapshot(): SnowPrefSnapshot {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  try {
    const pref = window.localStorage.getItem(SNOW_PREF_KEY);
    const dismissed = window.localStorage.getItem(PROMPT_DISMISSED_KEY) === "1";
    const enabled = pref !== "off";
    const hasPreference = pref === "on" || pref === "off";
    const promptVisible = !dismissed && pref === null;

    if (
      cachedClientSnapshot &&
      cachedClientSnapshot.hydrated === true &&
      cachedClientSnapshot.enabled === enabled &&
      cachedClientSnapshot.hasPreference === hasPreference &&
      cachedClientSnapshot.promptVisible === promptVisible
    ) {
      return cachedClientSnapshot;
    }

    cachedClientSnapshot = {
      hydrated: true,
      enabled,
      hasPreference,
      promptVisible,
    };
    return cachedClientSnapshot;
  } catch {
    cachedClientSnapshot ??= { hydrated: true, enabled: true, hasPreference: false, promptVisible: false };
    return cachedClientSnapshot;
  }
}

function subscribeSnowPref(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => {
    cachedClientSnapshot = null;
    onStoreChange();
  };
  window.addEventListener(SNOW_CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(SNOW_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function setChristmasSnowPreference(enabled: boolean, dismissPrompt = true): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SNOW_PREF_KEY, enabled ? "on" : "off");
    if (dismissPrompt) {
      window.localStorage.setItem(PROMPT_DISMISSED_KEY, "1");
    }
  } catch {
    // Ignore storage failures in restricted browsing modes
  }
  cachedClientSnapshot = null;
  window.dispatchEvent(new Event(SNOW_CHANGE_EVENT));
}

export function dismissChristmasPrompt(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROMPT_DISMISSED_KEY, "1");
  } catch {
    // Ignore
  }
  cachedClientSnapshot = null;
  window.dispatchEvent(new Event(SNOW_CHANGE_EVENT));
}

export function useChristmasSnow(defaultEnabled = true) {
  const snapshot = React.useSyncExternalStore(
    subscribeSnowPref,
    readClientSnapshot,
    () => SERVER_SNAPSHOT
  );

  const setEnabled = React.useCallback((next: boolean) => {
    setChristmasSnowPreference(next, true);
  }, []);

  const enabled = snapshot.hasPreference ? snapshot.enabled : defaultEnabled;
  const toggle = React.useCallback(() => {
    setChristmasSnowPreference(!enabled, true);
  }, [enabled]);

  return {
    hydrated: snapshot.hydrated,
    enabled: CHRISTMAS_FEATURE_ACTIVE && snapshot.hydrated && enabled,
    hasPreference: snapshot.hasPreference,
    promptVisible: CHRISTMAS_FEATURE_ACTIVE && snapshot.hydrated && snapshot.promptVisible,
    setEnabled,
    toggle,
    dismissPrompt: dismissChristmasPrompt,
  };
}

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  depth: number; // 0.25 (far) -> 1.0 (near)
  radius: number;
  mass: number;
  angle: number;
  angularVelocity: number;
  flutterPhase: number;
  flutterFreq: number;
  flutterAmp: number;
  kind: "dot" | "crystal" | "star";
  color: string;
  rimColor: string;
  alpha: number;
  shimmerPhase: number;
}

interface MistWisp {
  x: number;
  yRatio: number;
  radiusX: number;
  radiusY: number;
  speed: number;
  phase: number;
  baseAlpha: number;
}

interface CrystalPair {
  fill: string;
  rim: string;
}

function readTokenPalette(): { crystals: CrystalPair[]; mistFill: string } {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      crystals: [{ fill: "currentColor", rim: "currentColor" }],
      mistFill: "currentColor",
    };
  }
  const style = window.getComputedStyle(document.documentElement);
  const accent = style.getPropertyValue("--accent").trim() || "currentColor";
  const secondary = style.getPropertyValue("--secondary").trim() || accent;
  const ring = style.getPropertyValue("--ring").trim() || accent;
  const primary = style.getPropertyValue("--primary").trim() || ring;
  const chart5 = style.getPropertyValue("--chart-5").trim() || ring;
  return {
    crystals: [
      { fill: accent, rim: ring },
      { fill: secondary, rim: primary },
      { fill: chart5, rim: primary },
      { fill: ring, rim: primary },
    ],
    mistFill: accent,
  };
}

function createFlake(
  width: number,
  height: number,
  spawnAtTop: boolean,
  crystals: CrystalPair[]
): Flake {
  const depth = 0.22 + Math.random() * 0.78;
  const palette = crystals[Math.floor(Math.random() * crystals.length)];
  const roll = Math.random();
  const kind: Flake["kind"] =
    roll > 0.88 ? "crystal" : roll > 0.62 ? "star" : "dot";
  const radius =
    kind === "crystal"
      ? 2.4 + depth * 1.9
      : kind === "star"
        ? 1.6 + depth * 1.35
        : 0.85 + depth * 1.15;

  return {
    x: Math.random() * (width + 180) - 90,
    y: spawnAtTop ? -radius * 4 - Math.random() * 70 : Math.random() * height,
    vx: (Math.random() - 0.5) * 45,
    vy: 34 + depth * 58 + Math.random() * 18,
    depth,
    radius,
    mass: 0.45 + depth * 0.85,
    angle: Math.random() * Math.PI * 2,
    angularVelocity: (Math.random() - 0.5) * (0.9 + depth * 1.4),
    flutterPhase: Math.random() * Math.PI * 2,
    flutterFreq: 1.5 + Math.random() * 2.1,
    flutterAmp: 18 + (1.1 - depth) * 34,
    kind,
    color: palette.fill,
    rimColor: palette.rim,
    alpha: 0.3 + depth * 0.54,
    shimmerPhase: Math.random() * Math.PI * 2,
  };
}

function createMistWisps(width: number): MistWisp[] {
  const count = 10;
  return Array.from({ length: count }, (_, idx) => ({
    x: (width / count) * idx + Math.random() * 140,
    yRatio:
      idx % 3 === 0
        ? 0.78 + Math.random() * 0.18
        : idx % 3 === 1
          ? 0.45 + Math.random() * 0.25
          : 0.18 + Math.random() * 0.22,
    radiusX: 260 + Math.random() * 280,
    radiusY: 75 + Math.random() * 80,
    speed: 24 + Math.random() * 28,
    phase: Math.random() * Math.PI * 2,
    baseAlpha: 0.045 + Math.random() * 0.045,
  }));
}

function drawSixPointCrystal(
  ctx: CanvasRenderingContext2D,
  radius: number,
  fillColor: string,
  rimColor: string,
  detailed: boolean
) {
  ctx.lineCap = "round";
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = Math.max(0.95, radius * 0.17);

  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.stroke();

    if (detailed) {
      const b1 = -radius * 0.48;
      const b2 = -radius * 0.74;
      const arm1 = radius * 0.3;
      const arm2 = radius * 0.2;
      ctx.beginPath();
      ctx.moveTo(0, b1);
      ctx.lineTo(-arm1, b1 - arm1 * 0.75);
      ctx.moveTo(0, b1);
      ctx.lineTo(arm1, b1 - arm1 * 0.75);
      ctx.moveTo(0, b2);
      ctx.lineTo(-arm2, b2 - arm2 * 0.75);
      ctx.moveTo(0, b2);
      ctx.lineTo(arm2, b2 - arm2 * 0.75);
      ctx.stroke();
    }
  }

  // Crisp inner ice highlight so flake stands out on both white and light-blue cards
  ctx.fillStyle = fillColor;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.1, radius * 0.22), 0, Math.PI * 2);
  ctx.fill();
}

function SnowfallPhysicsCanvas({ hasPreference }: { hasPreference: boolean }) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const tokenPalette = readTokenPalette();
    const targetFlakeCount = Math.min(180, Math.max(85, Math.round((width * height) / 11500)));
    const flakes: Flake[] = Array.from({ length: targetFlakeCount }, () =>
      createFlake(width, height, false, tokenPalette.crystals)
    );
    const mistWisps: MistWisp[] = createMistWisps(width);

    // Subtle interactive pointer air wake (canvas remains pointer-events-none)
    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };
    let lastMouseTime = performance.now();

    const handleMouseMove = (e: MouseEvent) => {
      const now = performance.now();
      const dtMouse = Math.max(0.008, (now - lastMouseTime) / 1000);
      pointer.vx = Math.max(-450, Math.min(450, (e.clientX - pointer.x) / dtMouse));
      pointer.vy = Math.max(-450, Math.min(450, (e.clientY - pointer.y) / dtMouse));
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      lastMouseTime = now;
    };

    const handleMouseLeave = () => {
      pointer.active = false;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("mouseleave", handleMouseLeave);

    let rafId = 0;
    let lastTime = performance.now();
    let simTime = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.visibilityState === "hidden") {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      simTime += dt;

      // Decay pointer wake velocity smoothly
      pointer.vx *= Math.pow(0.05, dt);
      pointer.vy *= Math.pow(0.05, dt);

      ctx.clearRect(0, 0, width, height);

      // 1. Dynamic snow-squall wind field sweeping left & right across the screen
      const squallEnvelope = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(simTime * 0.22 - 0.8));
      const macroWind =
        Math.sin(simTime * 0.19) * 145 * squallEnvelope +
        Math.sin(simTime * 0.53 + 1.1) * 58 +
        Math.cos(simTime * 0.11) * 40;

      // 2. Periodic drifting winter mist ("meedumak") carried along by the wind squalls
      const mistBreath =
        (0.35 + 0.65 * squallEnvelope) * (0.55 + 0.45 * Math.sin(simTime * 0.31 - 0.5));
      for (const wisp of mistWisps) {
        const mistVx = (macroWind >= 0 ? wisp.speed : -wisp.speed) + macroWind * 0.48;
        wisp.x += mistVx * dt;
        if (wisp.x - wisp.radiusX > width + 100) {
          wisp.x = -wisp.radiusX - 100;
        } else if (wisp.x + wisp.radiusX < -100) {
          wisp.x = width + wisp.radiusX + 100;
        }
        const wave = 0.6 + 0.4 * Math.sin(simTime * 0.48 + wisp.phase);
        const wispAlpha = wisp.baseAlpha * mistBreath * wave;
        const cy =
          height * wisp.yRatio +
          Math.sin(simTime * 0.42 + wisp.phase) * 20;

        ctx.save();
        ctx.globalAlpha = Math.min(0.22, wispAlpha * 1.4);
        ctx.translate(wisp.x, cy);
        ctx.scale(1, wisp.radiusY / wisp.radiusX);
        const grad = ctx.createRadialGradient(0, 0, wisp.radiusX * 0.08, 0, 0, wisp.radiusX);
        grad.addColorStop(0, tokenPalette.mistFill);
        grad.addColorStop(1, "transparent");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, wisp.radiusX, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3. Advance & render each snowflake with snowstorm eddies, drag, flutter, spin, and air wake
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];

        const spatialShear = Math.sin(f.y * 0.011 + simTime * 1.35 + f.flutterPhase) * (35 + squallEnvelope * 48);
        const flutter = Math.sin(simTime * f.flutterFreq + f.flutterPhase) * f.flutterAmp;
        const targetVx = macroWind * (0.45 + f.depth * 0.7) + spatialShear + flutter;
        const drag = 2.4 / f.mass;

        f.vx += (targetVx - f.vx) * Math.min(1, drag * dt);

        // Terminal fall + turbulent updraft eddies so powder flakes swirl sideways & dip naturally
        const updraft = Math.sin(f.x * 0.008 + simTime * 0.95 + f.flutterPhase) * (14 + squallEnvelope * 22);
        const terminalVy = Math.max(12, 32 + f.depth * 56 - updraft * (1.15 - f.depth));
        f.vy += (terminalVy - f.vy) * Math.min(1, 2.3 * dt);

        // Mouse air-wake repulsion
        if (pointer.active) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          const wakeRadius = 115;
          if (distSq > 1 && distSq < wakeRadius * wakeRadius) {
            const dist = Math.sqrt(distSq);
            const strength = (1 - dist / wakeRadius) * (0.5 + f.depth * 0.7);
            f.vx += ((dx / dist) * 160 + pointer.vx * 0.24) * strength * dt * 4;
            f.vy += ((dy / dist) * 100 + pointer.vy * 0.16) * strength * dt * 4;
          }
        }

        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.angle += f.angularVelocity * (1 + Math.abs(f.vx) * 0.006) * dt;

        // Horizontal wraparound so storm gusts carry flakes seamlessly across screen edges
        if (f.x < -85) f.x = width + 80;
        if (f.x > width + 85) f.x = -80;

        if (f.y - f.radius * 3 > height) {
          flakes[i] = createFlake(width, height, true, tokenPalette.crystals);
          continue;
        }

        const shimmer = 0.85 + 0.15 * Math.sin(simTime * 2.6 + f.shimmerPhase);
        ctx.save();
        ctx.globalAlpha = Math.min(0.92, f.alpha * shimmer);

        if (f.kind === "dot") {
          const speedSq = f.vx * f.vx + f.vy * f.vy;
          if (speedSq > 9000) {
            // Subtle windblown motion streak for fast snow powder during gusts
            const streakScale = 0.026;
            ctx.strokeStyle = f.rimColor;
            ctx.lineCap = "round";
            ctx.lineWidth = Math.max(1.1, f.radius * 1.25);
            ctx.beginPath();
            ctx.moveTo(f.x - f.vx * streakScale, f.y - f.vy * streakScale);
            ctx.lineTo(f.x, f.y);
            ctx.stroke();

            ctx.fillStyle = f.color;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = f.color;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = f.rimColor;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        } else {
          ctx.translate(f.x, f.y);
          ctx.rotate(f.angle);
          drawSixPointCrystal(ctx, f.radius, f.color, f.rimColor, f.kind === "crystal");
        }

        ctx.restore();
      }
    };

    const observer = new ResizeObserver(([entry]) => {
      if (!entry.contentRect.width) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    });
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-seasonal-default={!hasPreference || undefined}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-30 no-print"
    />
  );
}

/**
 * Global seasonal snowfall overlay + non-intrusive first-visit prompt.
 * Mount once inside root layout to show everywhere across the system.
 */
export function ChristmasAnimation() {
  const { enabled, hasPreference, promptVisible, setEnabled, dismissPrompt } = useChristmasSnow();

  if (!CHRISTMAS_FEATURE_ACTIVE) {
    return null;
  }

  return (
    <>
      {enabled && <SnowfallPhysicsCanvas hasPreference={hasPreference} />}

      {promptVisible && (
        <aside
          data-seasonal-default
          aria-label="Seasonal snow effect preference"
          className="fixed bottom-24 md:bottom-5 right-4 sm:right-6 z-40 max-w-xs w-[calc(100vw-2rem)] bg-background border border-border rounded-2xl p-4 shadow-lg animate-in fade-in slide-in-from-bottom-4 duration-300 no-print"
        >
          <div className="flex items-start gap-3">
            <Snowflake aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold text-foreground leading-snug">
                  Seasonal snow effect
                </p>
                <button
                  type="button"
                  onClick={dismissPrompt}
                  aria-label="Dismiss seasonal notice"
                  className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground leading-snug">
                Switch snow on or off anytime in My profile.
              </p>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEnabled(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Let it snow</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEnabled(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-card hover:bg-secondary text-foreground border border-border text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Turn off</span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}

/**
 * Reusable Settings Toggle Card for Student, Teacher, Staff, Admin & Super Admin Settings pages.
 */
export function ChristmasSnowToggleCard({
  variant = "default",
}: {
  variant?: "default" | "admin";
}) {
  const { hydrated, enabled, setEnabled } = useChristmasSnow();

  if (!CHRISTMAS_FEATURE_ACTIVE) {
    return null;
  }

  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-4 border rounded-2xl p-5",
        variant === "admin"
          ? "bg-background border-border"
          : "bg-card border-border"
      )}
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-sm sm:text-base font-semibold text-foreground">
            Snow effect
          </h3>
          <span
            className={cn(
              "px-2.5 py-0.5 rounded-full text-xs font-medium border",
              enabled
                ? "bg-secondary text-primary border-border"
                : "bg-muted text-muted-foreground border-border"
            )}
          >
            {hydrated ? (enabled ? "On" : "Off") : "Loading"}
          </span>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Show gentle snowflakes across pages.
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        <Wind aria-hidden="true" className="size-4 text-muted-foreground" />
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Toggle snow effect"
          disabled={!hydrated}
          onClick={() => setEnabled(!enabled)}
          className={cn(
            "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50",
            enabled
              ? "bg-primary border-primary"
              : "bg-muted border-border"
          )}
        >
          <span
            className={cn(
              "inline-block size-5 transform rounded-full bg-background shadow-2xs transition-transform",
              enabled ? "translate-x-6" : "translate-x-1"
            )}
          />
        </button>
      </div>
    </div>
  );
}
