"use client";

import { useEffect, useRef } from "react";

interface FireworksProps {
  className?: string;
  colors: string[];
  glow: number;
  intensity: number;
  lineWidth: number;
  seed: number;
  sparks: number;
  speed: number;
  trails: number;
}

// Paint the cloth once. The lettering and trim move with the same folds.
function createFlyby(ctx: CanvasRenderingContext2D, style: CSSStyleDeclaration) {
  const color = (name: string) => style.getPropertyValue("--" + name).trim();
  const navy = color("flight-navy"), gold = color("flight-gold");
  const red = color("destructive"), white = color("card"), sky = color("edit-soft");
  const cloth = document.createElement("canvas");
  cloth.width = 640;
  cloth.height = 108;
  const print = cloth.getContext("2d");
  if (!print) return;
  print.scale(2, 2);
  print.fillStyle = navy;
  print.fillRect(0, 0, 320, 54);
  print.fillStyle = gold;
  print.fillRect(0, 3, 320, 2);
  print.fillRect(0, 49, 320, 2);
  print.font = "bold 27px Arial, sans-serif";
  print.textAlign = "center";
  print.textBaseline = "middle";
  print.fillStyle = white;
  print.fillText("Happy New Year 2027!", 160, 28, 292);

  // Passenger jet in a shallow bank. The tail cone is the tow point.
  const metal = color("flight-metal");
  const body = ctx.createLinearGradient(0, -13, 0, 16);
  body.addColorStop(0, metal);
  body.addColorStop(0.12, white);
  body.addColorStop(0.42, sky);
  body.addColorStop(0.72, metal);
  body.addColorStop(1, navy);
  const wing = ctx.createLinearGradient(0, 4, 0, 43);
  wing.addColorStop(0, metal);
  wing.addColorStop(0.5, sky);
  wing.addColorStop(1, metal);
  const engine = ctx.createLinearGradient(0, 18, 0, 38);
  engine.addColorStop(0, navy);
  engine.addColorStop(0.3, color("edit"));
  engine.addColorStop(1, navy);
  const belly = ctx.createLinearGradient(0, 5, 0, 17);
  belly.addColorStop(0, color("edit-hover"));
  belly.addColorStop(0.64, navy);
  belly.addColorStop(1, metal);
  const doors = new Path2D();
  for (const x of [51, 111, 186]) doors.roundRect(x, -8, 6, 13, 1.8);
  const windows = new Path2D();
  for (let x = 43; x < 198; x += 5) {
    if (x !== 53 && x !== 113 && x !== 188) windows.roundRect(x, -5, 2.8, 3.6, 1.3);
  }
  const parts = [
    // Far wing, nacelle and swept fin
    ["M101 -7 L65 -40 L56 -46 L59 -37 L80 -7Z", metal],
    ["M78 -27 L100 -30 Q106 -26 101 -19 L82 -18Z", navy],
    ["M12 -3 L2 -52 L13 -51 Q17 -51 22 -43 L51 -8Z", navy],
    ["M5 -39 Q15 -34 30 -32 L37 -23 Q16 -27 7 -30Z", red],
    ["M7 -29 Q19 -25 37 -22 L40 -19 Q17 -21 8 -25Z", gold],
    ["M0 0 Q7 -8 44 -11 Q68 -14 188 -13 Q204 -13 215 -4 Q228 0 228 6 Q226 15 196 16 L77 16 Q47 15 0 0Z", body],
    ["M8 2 Q59 11 127 8 L226 6 Q222 15 196 16 H76 Q45 15 8 2Z", belly],
    ["M24 4 Q85 9 222 4 Q128 11 51 8Z", gold],
    ["M199 -9 L205 -9 L211 -5 L207 -4 L202 -5Z M210 -8 L218 -3 L213 -3Z", navy],
    ["M14 -2 L-6 8 L3 9 L39 -1Z", metal],
    ["M9 7 L38 -1 L26 5Z", navy],
    // Near wing, winglet, pylon and turbine intake
    ["M99 4 L145 4 L62 44 L48 44Z", wing],
    ["M99 4 L145 4 L132 8 L94 8Z", metal],
    ["M98 5 L50 43 L60 38Z", white],
    ["M67 34 L112 12 L82 29Z", metal],
    ["M48 44 L35 32 L43 33 L56 44Z", navy],
    ["M57 44 L139 6 L62 44Z", navy],
    ["M108 16 L133 9 L128 25 L109 27Z", metal],
    ["M99 25 L112 22 L113 35 L99 32Z", navy],
    ["M106 22 Q126 16 139 19 L140 37 Q121 39 106 34Z", engine],
    ["M110 23 Q125 18 138 20 L138 22 L110 24Z", sky],
    ["M138 18 A7 10 0 1 0 138 38 A7 10 0 1 0 138 18", metal],
    ["M139 20 A5 8 0 1 0 139 36 A5 8 0 1 0 139 20", navy],
  ] as const;
  const jetScale = 0.48;
  const nose = 230 * jetScale;
  const plane = parts.map(([path, fill]) => ({ path: new Path2D(path), fill }));

  return (seconds: number, width: number, height: number) => {
    const scale = Math.min(1.1, Math.max(0.62, width / 565), height / 285);
    const velocity = 0.65 * Math.min(155, Math.max(66, width / 8));
    const distance = width + (nose + 392) * scale;
    const travel = (seconds * velocity) % (distance + 6 * velocity);
    if (travel > distance) return;

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.translate(travel - nose * scale, Math.min(93, height * 0.115) + 3 * Math.sin(seconds * 1.1));
    ctx.scale(scale, scale);
    const pitch = seconds * 1.1;
    const sag = 9 + 2.1 * Math.sin(pitch - 1) + 0.8 * Math.sin(seconds * 2.3);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = metal;
    ctx.beginPath();
    ctx.moveTo(-70, sag - 26);
    ctx.quadraticCurveTo(-35, sag / 2 - 11, 0, 0);
    ctx.quadraticCurveTo(-35, sag / 2 + 15, -70, sag + 26);
    ctx.stroke();

    // Carry each gust down the cloth. Folds shorten its projected length.
    const wave = (free: number) => {
      const t = seconds - 2.55 * free;
      const gust = 0.75 + 0.25 * Math.sin(t * 1.17);
      const phase = 3.25 * t + 0.35 * Math.sin(1.4 * t);
      const flutter = Math.sin(t * 7.3 + 0.7);
      const fold = free * gust * (Math.cos(phase) + 0.24 * flutter);
      const lift = 6 * Math.sin(t * 1.45) + 7 * gust * Math.sin(phase);
      return {
        x: -70 - 320 * free + free * (3 + 2.4 * Math.sin(phase)),
        y: sag + free * (5 + lift + free * 1.6 * flutter),
        fold,
      };
    };
    let left = wave(1);
    for (let x = 0; x < 320; x += 4) {
      const right = wave(1 - (x + 4) / 320);
      // Shear each strip to join the next one without stepping the lettering.
      ctx.save();
      ctx.translate(left.x, left.y);
      ctx.transform((right.x - left.x) / 4, (right.y - left.y) / 4, 0, 1 - 0.065 * left.fold, 0, 0);
      ctx.drawImage(cloth, x * 2, 0, 9, 108, 0, -27, 4.5, 54);
      ctx.fillStyle = left.fold > 0 ? white : navy;
      ctx.globalAlpha = Math.abs(left.fold) * (left.fold > 0 ? 0.13 : 0.3);
      ctx.fillRect(0, -27, 4, 54);
      ctx.restore();
      left = right;
    }
    ctx.fillStyle = gold;
    ctx.fillRect(-71, sag - 28, 3, 56);

    ctx.scale(jetScale, jetScale);
    ctx.rotate(-0.036 + 0.019 * Math.cos(pitch) + 0.005 * Math.sin(seconds * 2.1));
    for (const part of plane) {
      ctx.fillStyle = part.fill;
      ctx.fill(part.path);
    }
    ctx.fillStyle = navy;
    ctx.fill(windows);
    ctx.strokeStyle = metal;
    ctx.lineWidth = 0.95;
    ctx.stroke(doors);
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.ellipse(139, 28, 1.8, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Steady wingtip light and a small intermittent anti-collision beacon.
    ctx.shadowBlur = 3;
    ctx.fillStyle = ctx.shadowColor = red;
    ctx.beginPath();
    ctx.arc(36, 33, 2.2, 0, 2 * Math.PI);
    ctx.fill();
    ctx.globalAlpha = Math.max(0, Math.cos(seconds * 4.6)) ** 16;
    ctx.fillRect(117, -16, 4, 4);
    ctx.restore();
  };
}

export function Fireworks({
  className, colors, glow, intensity, lineWidth, seed, sparks, speed, trails,
}: FireworksProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !colors.length || speed <= 0 || intensity <= 0) return;

    const style = getComputedStyle(canvas);
    const flyby = createFlyby(ctx, style);
    const palette = colors.map(c => c.startsWith("--") ? style.getPropertyValue(c).trim() : c);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let state = seed;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };

    let width = 0, height = 0, frame = 0, last = 0, clock = 0, next = 0;
    let fireworksOpacity = 0.5;
    const maxLife = 1.35;
    function launch(index: number, count: number, outward: boolean, hue: number) {
      // Separate launch lanes keep every rocket visible even on narrow screens.
      const lane = index / (count - 1) - 0.5;
      const fromX = width * (0.5 + lane * (outward ? 0.35 : 0.88) + (random() - 0.5) * 0.07);
      const angle = lane || (random() < 0.5 ? -0.5 : 0.5);
      const offset = Math.min(width * (0.22 + random() * 0.12), height * 0.44);
      const x = fromX + angle * offset * (outward ? 1 : -1);
      const y = height * (0.18 + random() * 0.29);
      const flight = 0.28 + 0.32 * (1 - y / height) + random() * 0.08;
      const radius = Math.min(width * (count === 3 ? 0.22 : 0.28), height * 0.24, 195) * (0.8 + random() * 0.28);
      const color = (hue + index) % palette.length;
      const accent = (color + 1 + Math.floor(random() * (palette.length - 1))) % palette.length;
      const drift = (x - fromX) * 0.16;
      const gravity = Math.min(height * 0.65, 540);
      // Two concentric shells projected from 3D, with varied drag and burn times.
      const layers = Array.from({ length: 8 }, (_, i) => ({
        color: palette[i < 4 ? color : accent],
        life: maxLife - (i % 4) * 0.13 - (i < 4 ? 0 : 0.22),
        drag: 2.1 + random() * 1.35,
        rays: Array.from({ length: Math.floor((sparks + 7 - i) / 8) }, (_, j) => {
          const angle = (8 * j + i + random()) * Math.PI * 2 / sparks;
          const depth = random() * 2 - 1;
          const length = radius * Math.sqrt(1 - depth ** 2) * (i < 4 ? 1 : 0.58) * (0.88 + random() * 0.25);
          return {
            x: length * Math.cos(angle),
            y: length * Math.sin(angle),
            size: lineWidth * (1.35 + depth * 0.52),
            wind: (random() - 0.5) * 18,
            burn: random() * 0.17,
          };
        }),
      }));
      return { start: clock, x, y, fromX, flight, gravity, drift, layers };
    }
    let shells: ReturnType<typeof launch>[] = [];

    const drawShell = (shell: ReturnType<typeof launch>) => {
      const { x, y, fromX, flight, gravity, drift, layers } = shell;
      const age = clock - shell.start - flight;
      if (age < 0) {
        // Vertical velocity falls as the rocket approaches its apex.
        const t = 1 + age / flight;
        const rise = height + 5 - y;
        const headX = fromX + (x - fromX) * t;
        const headY = y + rise * (1 - t) ** 2;
        ctx.strokeStyle = ctx.fillStyle = ctx.shadowColor = layers[0].color;
        ctx.shadowBlur = glow * 3;
        for (let i = 0; i < 16; i++) {
          const u = t - i * 0.009 * trails;
          if (u <= 0) break;
          const v = Math.max(0, u - 0.009 * trails);
          ctx.globalAlpha = fireworksOpacity * ((1 - i / 16) ** 2);
          ctx.lineWidth = lineWidth * (2 - i / 10);
          ctx.beginPath();
          ctx.moveTo(fromX + (x - fromX) * u, y + rise * (1 - u) ** 2);
          ctx.lineTo(fromX + (x - fromX) * v, y + rise * (1 - v) ** 2);
          ctx.stroke();
        }
        ctx.globalAlpha = fireworksOpacity;
        ctx.beginPath();
        ctx.arc(headX, headY, 2.6 * lineWidth, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      // Integrate gravity with linear drag at the head and tail of each spark.
      if (age < 0.09) {
        ctx.globalAlpha = fireworksOpacity * ((1 - age / 0.09) * 0.85);
        ctx.fillStyle = ctx.shadowColor = layers[0].color;
        ctx.shadowBlur = glow * 14;
        ctx.beginPath();
        ctx.arc(x, y, 3 + age * 85, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = glow * 1.5;
      for (const { life, color, drag, rays } of layers) {
        if (age >= life) continue;
        const tail = Math.max(0, age - 0.045 - trails * 0.075);
        const spread = 1 - Math.exp(-drag * age);
        const past = 1 - Math.exp(-drag * tail);
        const fall = gravity / drag * (age - spread / drag);
        const pastFall = gravity / drag * (tail - past / drag);
        const fade = Math.min(1, (life - age) / 0.48);
        ctx.strokeStyle = ctx.fillStyle = ctx.shadowColor = color;
        ctx.globalAlpha = fireworksOpacity * (fade * 0.75);
        ctx.lineWidth = lineWidth * (0.55 + fade * 0.55);
        ctx.beginPath();
        for (const ray of rays) {
          if (age + ray.burn >= life) continue;
          const dx = ray.x + drift / drag;
          ctx.moveTo(x + dx * past + ray.wind * tail, y + ray.y * past + pastFall);
          ctx.lineTo(x + dx * spread + ray.wind * age, y + ray.y * spread + fall);
        }
        ctx.stroke();
        ctx.globalAlpha = fireworksOpacity * (fade);
        ctx.beginPath();
        for (const ray of rays) {
          const size = ray.size * Math.min(1, (life - age - ray.burn) * 4);
          if (size <= 0) continue;
          const px = x + (ray.x + drift / drag) * spread + ray.wind * age;
          const py = y + ray.y * spread + fall;
          ctx.moveTo(px + size, py);
          ctx.arc(px, py, size, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 1000 / 30 - 1) return;
      clock += Math.min(now - last, 80) * speed / 1000;
      last = now;
      ctx.clearRect(0, 0, width, height);
      if (clock >= next) {
        const count = random() < 0.5 ? 2 : 3;
        const outward = random() < 0.5;
        const hue = Math.floor(random() * palette.length);
        for (let i = 0; i < count; i++) shells.push(launch(i, count, outward, hue));
        next = clock + (2.15 + random() * 0.55) / intensity;
      }
      shells = shells.filter(shell => clock - shell.start < shell.flight + maxLife);
      shells.forEach(drawShell);
      flyby?.(clock / speed, width, height);
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      canvas.width = canvas.height = 0;
      if (document.hidden || reduced.matches) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      fireworksOpacity = width >= 640 ? 0.6 : 0.5;
      const scale = Math.min(window.devicePixelRatio, 1.5);
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.scale(scale, scale);
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "round";
      ctx.shadowBlur = glow;
      shells = [];
      clock = next = 0;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };
    sync();
    window.addEventListener("resize", sync);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", sync);
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
    };
  }, [colors, glow, intensity, lineWidth, seed, sparks, speed, trails]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
