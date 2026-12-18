import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Sunrise, Sunset } from "lucide-react";
import { placeHour, Tides, tidesFor } from "../lib/tides";
import { MoonPhase } from "./MoonPhase";

const W = 240;
const H = 44;

export function curve(t: Pick<Tides, "levels" | "utc_offset_seconds">) {
  const hs = t.levels.map((l) => l.height);
  const min = Math.min(...hs);
  const span = Math.max(...hs) - min || 1;
  const pts = hs.map((h, i) => [(i / Math.max(1, hs.length - 1)) * W, H - 4 - ((h - min) / span) * (H - 8)] as const);
  const d = pts.map(([x, y], i) => {
    if (!i) return `M${x},${y}`;
    const [px, py] = pts[i - 1];
    const cx = (px + x) / 2;
    return `C${cx},${py} ${cx},${y} ${x},${y}`;
  }).join(" ");
  const nowH = placeHour(t.utc_offset_seconds);
  const idx = Math.min(hs.length - 1, Math.max(0, nowH));
  const lo = Math.floor(idx);
  const hi = Math.min(hs.length - 1, lo + 1);
  const y = pts[lo][1] + (pts[hi][1] - pts[lo][1]) * (idx - lo);
  return { d, area: `${d} L${W},${H} L0,${H} Z`, now: [(idx / Math.max(1, hs.length - 1)) * W, y] as const };
}

export function TideCurve({ lat, lon, className = "", testId = "tide-curve", showEvents = true, label, moon = false, day = 0 }: { lat?: number; lon?: number; className?: string; testId?: string; showEvents?: boolean; label?: string; moon?: boolean; day?: number }) {
  const [tides, setTides] = useState<Tides | null>(null);
  const has = typeof lat === "number" && typeof lon === "number";
  useEffect(() => {
    setTides(null);
    if (has) tidesFor(lat as number, lon as number, day).then(setTides);
  }, [has, lat, lon, day]);
  if (!tides || tides.levels.length < 6) return null;
  const { d, area, now } = curve(tides);
  const labelOffset = label ? 19 : 0;
  return (
    <div data-testid={testId} className={`relative ${className}`}>
      {label && <p className="mb-1 font-mono text-[10px] opacity-80">{label} · {tides.timezone}</p>}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-11 w-full overflow-visible" aria-label="Today's tide pattern" role="img">
        <defs>
          <linearGradient id={`${testId}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${testId}-fill)`} />
        <path d={d} fill="none" stroke="#7DD3FC" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
      {day === 0 && <span data-testid={`${testId}-now`} title="now" className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#FF6B6B] shadow-[0_0_8px_#FF6B6B]"
        style={{ left: `${(now[0] / W) * 100}%`, top: `${(labelOffset + (now[1] / H) * 44)}px` }} />}
      {showEvents && (
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px]">
          {tides.events.map((e) => (
            <span key={e.type + e.time} className="flex items-center gap-0.5">
              {e.type === "high" ? <ArrowUp size={10} className="text-[#7DD3FC]" /> : <ArrowDown size={10} className="text-[#7DD3FC]/70" />}
              {e.type} {e.time}
            </span>
          ))}
          {!label && <span className="opacity-60">{tides.timezone}</span>}
          {moon && tides.sunrise && tides.sunset && (
            <span data-testid={`${testId}-sun`} title="sunrise and sunset" className="flex items-center gap-1 opacity-90">
              <Sunrise size={10} className="text-[#FBBF24]" /> {tides.sunrise}
              <Sunset size={10} className="ml-1 text-[#FB923C]" /> {tides.sunset}
            </span>
          )}
          {moon && <MoonPhase className="opacity-80" date={tides.date ? new Date(`${tides.date}T12:00:00`) : undefined} />}
        </p>
      )}
    </div>
  );
}
