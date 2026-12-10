import { useEffect, useRef } from "react";

interface HeroVfxCanvasProps {
  burstKey: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  kind: "petal" | "ember" | "burst";
  angle: number;
  spin: number;
  wobble: number;
  hue: string;
  life?: number;
  maxLife?: number;
}

const PETAL_COLORS = [
  "rgba(181, 88, 108, 0.42)",
  "rgba(222, 152, 158, 0.5)",
  "rgba(109, 31, 50, 0.25)",
];
const GOLD_COLORS = [
  "rgba(197, 155, 87, 0.72)",
  "rgba(232, 198, 130, 0.8)",
  "rgba(255, 240, 205, 0.85)",
];

export function HeroVfxCanvas({ burstKey }: HeroVfxCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const seedParticles = () => {
      const list: Particle[] = [];
      for (let i = 0; i < 42; i++) {
        list.push({
          x: Math.random() * (width || 1100),
          y: Math.random() * (height || 640),
          vx: (Math.random() - 0.5) * 0.35,
          vy: -0.25 - Math.random() * 0.45,
          size: 1.5 + Math.random() * 2.8,
          alpha: 0.3 + Math.random() * 0.55,
          kind: "ember",
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.02,
          wobble: Math.random() * 100,
          hue: GOLD_COLORS[i % GOLD_COLORS.length],
        });
      }
      for (let i = 0; i < 24; i++) {
        list.push({
          x: Math.random() * (width || 1100),
          y: Math.random() * (height || 640),
          vx: (Math.random() - 0.4) * 0.45,
          vy: 0.35 + Math.random() * 0.5,
          size: 5 + Math.random() * 6,
          alpha: 0.4 + Math.random() * 0.4,
          kind: "petal",
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.03,
          wobble: Math.random() * 100,
          hue: PETAL_COLORS[i % PETAL_COLORS.length],
        });
      }
      particlesRef.current = list;
    };

    resize();
    seedParticles();

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      };
      // Subtle cursor gold glint
      if (!prefersReduced && particlesRef.current.length < 140 && Math.random() > 0.45) {
        particlesRef.current.push({
          x: pointerRef.current.x + (Math.random() - 0.5) * 14,
          y: pointerRef.current.y + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 0.8,
          vy: -0.4 - Math.random() * 0.7,
          size: 1.4 + Math.random() * 1.8,
          alpha: 0.85,
          kind: "burst",
          angle: 0,
          spin: 0,
          wobble: 0,
          hue: GOLD_COLORS[Math.floor(Math.random() * GOLD_COLORS.length)],
          life: 0,
          maxLife: 34,
        });
      }
    };

    const onPointerLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener("resize", resize);
    const parent = canvas.parentElement;
    parent?.addEventListener("pointermove", onPointerMove);
    parent?.addEventListener("pointerleave", onPointerLeave);

    let tick = 0;
    const render = () => {
      tick += 0.016;
      ctx.clearRect(0, 0, width, height);

      // Soft volumetric light shafts from top-center portico
      const beamGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.1,
        20,
        width * 0.5,
        height * 0.45,
        Math.max(width, height) * 0.65,
      );
      beamGrad.addColorStop(0, "rgba(255, 250, 238, 0.65)");
      beamGrad.addColorStop(0.55, "rgba(251, 240, 232, 0.2)");
      beamGrad.addColorStop(1, "rgba(244, 224, 222, 0)");
      ctx.fillStyle = beamGrad;
      ctx.fillRect(0, 0, width, height);

      if (pointerRef.current.active) {
        const cursorGlow = ctx.createRadialGradient(
          pointerRef.current.x,
          pointerRef.current.y,
          4,
          pointerRef.current.x,
          pointerRef.current.y,
          140,
        );
        cursorGlow.addColorStop(0, "rgba(231, 200, 138, 0.22)");
        cursorGlow.addColorStop(1, "rgba(231, 200, 138, 0)");
        ctx.fillStyle = cursorGlow;
        ctx.fillRect(0, 0, width, height);
      }

      const list = particlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];

        if (!prefersReduced) {
          p.wobble += 0.03;
          p.angle += p.spin;
          p.x += p.vx + (p.kind === "petal" ? Math.sin(p.wobble) * 0.35 : Math.cos(p.wobble) * 0.12);
          p.y += p.vy;

          if (p.kind === "burst") {
            p.vy += 0.035;
            p.vx *= 0.98;
            p.life = (p.life ?? 0) + 1;
            if ((p.life ?? 0) >= (p.maxLife ?? 40)) {
              list.splice(i, 1);
              continue;
            }
          }

          // Pointer repulsion / magnetic swirl
          if (pointerRef.current.active && p.kind !== "burst") {
            const dx = p.x - pointerRef.current.x;
            const dy = p.y - pointerRef.current.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 12000 && distSq > 4) {
              const force = (1 - distSq / 12000) * 0.45;
              const dist = Math.sqrt(distSq);
              p.x += (dx / dist) * force * 2.2;
              p.y += (dy / dist) * force * 2.2;
            }
          }

          if (p.kind === "ember") {
            if (p.y < -12) p.y = height + 12;
            if (p.x < -12) p.x = width + 12;
            if (p.x > width + 12) p.x = -12;
          } else if (p.kind === "petal") {
            if (p.y > height + 16) {
              p.y = -16;
              p.x = Math.random() * width;
            }
            if (p.x < -20) p.x = width + 20;
            if (p.x > width + 20) p.x = -20;
          }
        }

        ctx.save();
        if (p.kind === "burst") {
          const progress = (p.life ?? 0) / (p.maxLife ?? 40);
          ctx.globalAlpha = Math.max(0, 1 - progress);
        } else {
          ctx.globalAlpha = p.alpha * (0.85 + 0.15 * Math.sin(tick * 2 + p.wobble));
        }

        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.hue;

        if (p.kind === "petal") {
          // 3D tumbling petal silhouette
          const tilt = 0.45 + 0.55 * Math.abs(Math.cos(p.wobble * 1.4));
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.52 * tilt, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      parent?.removeEventListener("pointermove", onPointerMove);
      parent?.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  // Wax-seal radial gold/rose particle burst on unseal
  useEffect(() => {
    if (burstKey === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width * 0.5;
    const cy = rect.height * 0.62;

    for (let i = 0; i < 42; i++) {
      const theta = (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.2;
      const speed = 1.6 + Math.random() * 4.4;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(theta) * speed,
        vy: Math.sin(theta) * speed - 1.5,
        size: 1.8 + Math.random() * 3.2,
        alpha: 0.95,
        kind: "burst",
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.15,
        wobble: 0,
        hue:
          i % 3 === 0
            ? "rgba(109, 31, 50, 0.85)"
            : GOLD_COLORS[i % GOLD_COLORS.length],
        life: 0,
        maxLife: 45 + Math.floor(Math.random() * 20),
      });
    }
  }, [burstKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-0"
    />
  );
}
