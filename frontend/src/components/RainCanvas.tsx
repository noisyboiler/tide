import { useEffect, useRef } from "react";

interface Drop { x: number; y: number; z: number; len: number; v: number; end: number }
interface Splash { x: number; y: number; t: number; z: number }

export function RainCanvas({ intensity, slant }: { intensity: number; slant: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, ctx = c?.getContext("2d");
    if (!c || !ctx || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let w = 0, h = 0, raf = 0, last = performance.now();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const resize = () => { w = c.clientWidth; h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize();
    const tan = Math.tan((slant * Math.PI) / 180);
    const spawn = (d: Partial<Drop> = {}): Drop => {
      const z = 0.25 + Math.random() ** 1.6 * 0.75;
      return { x: Math.random() * (w + h * tan) - h * tan * 0.5, y: -Math.random() * h, z, len: 8 + 26 * z, v: 500 + 1100 * z, end: h * (0.55 + 0.45 * z + Math.random() * 0.05), ...d };
    };
    const count = Math.round((w * h) / 2600 * intensity);
    const drops: Drop[] = Array.from({ length: count }, () => spawn({ y: Math.random() * h }));
    const splashes: Splash[] = [];
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";
      for (const d of drops) {
        const dy = d.v * dt;
        d.y += dy;
        d.x += dy * tan;
        if (d.y > d.end) {
          if (d.z > 0.6 && splashes.length < 160) splashes.push({ x: d.x, y: d.end, t: 0, z: d.z });
          Object.assign(d, spawn());
          continue;
        }
        ctx.strokeStyle = `rgba(200,225,245,${0.07 + 0.28 * d.z * Math.min(1, intensity + 0.3)})`;
        ctx.lineWidth = 0.5 + d.z * 1.1;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * tan, d.y - d.len);
        ctx.stroke();
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.t += dt;
        if (s.t > 0.28) { splashes.splice(i, 1); continue; }
        const k = s.t / 0.28;
        ctx.strokeStyle = `rgba(210,232,248,${0.35 * (1 - k) * s.z})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, 2 + 9 * k * s.z, (2 + 9 * k * s.z) * 0.28, 0, Math.PI, 2 * Math.PI);
        ctx.stroke();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    addEventListener("resize", resize);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", resize); };
  }, [intensity, slant]);
  return <canvas ref={ref} data-testid="rain-canvas" className="absolute inset-0 h-full w-full" />;
}
