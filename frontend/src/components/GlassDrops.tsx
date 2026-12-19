import { useMemo } from "react";

export function GlassDrops({ count = 12 }: { count?: number }) {
  const drops = useMemo(() => Array.from({ length: count }, (_, i) => {
    const size = 7 + Math.random() * 12;
    return { i, size, left: Math.random() * 98, top: Math.random() * 60, dur: 9 + Math.random() * 16, delay: -Math.random() * 20, still: Math.random() < 0.35 };
  }), [count]);
  const beads = useMemo(() => Array.from({ length: count * 2 }, (_, i) => ({ i, size: 2 + Math.random() * 4, left: Math.random() * 100, top: Math.random() * 100 })), [count]);
  return (
    <div data-testid="glass-drops" className="wx-glass">
      {beads.map((b) => <span key={`b${b.i}`} className="wx-bead" style={{ width: b.size, height: b.size, left: `${b.left}%`, top: `${b.top}%` }} />)}
      {drops.map((d) => (
        <span key={d.i} className={`wx-drop ${d.still ? "wx-drop-still" : ""}`}
          style={{ width: d.size, height: d.size * 1.25, left: `${d.left}%`, top: `${d.top}%`, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s` }} />
      ))}
    </div>
  );
}
