import { useEffect, useState } from "react";
import { Tides, tidesFor } from "../lib/tides";

const range = (t: Tides | null) => {
  if (!t || t.levels.length < 2) return null;
  const hs = t.levels.map((l) => l.height);
  return Math.max(...hs) - Math.min(...hs);
};

export function TideRange({ lat, lon, day, onPick }: { lat: number; lon: number; day: number; onPick: (i: number) => void }) {
  const [week, setWeek] = useState<(number | null)[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  useEffect(() => {
    Promise.all([0, 1, 2, 3, 4, 5, 6].map((d) => tidesFor(lat, lon, d))).then((ts) => {
      setWeek(ts.map(range));
      setLabels(ts.map((t, i) => (t?.date ? new Date(`${t.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" }) : String(i))));
    });
  }, [lat, lon]);
  const known = week.filter((r): r is number => r !== null);
  if (!known.length) return null;
  const max = Math.max(...known), min = Math.min(...known);
  const today = week[day];
  const kind = today === null ? "" : max - min < 0.3 ? "" : today >= max - (max - min) * 0.25 ? "spring tides" : today <= min + (max - min) * 0.25 ? "neap tides" : "";
  return (
    <div data-testid="tide-range" className="mt-5 border-t border-[#1E3A57]/70 pt-4">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-display font-semibold">tide range</span>
        {today !== null && <span data-testid="tide-range-value" className="font-mono text-[#7DD3FC]">about {today.toFixed(1)} m</span>}
        {kind && <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FBBF24]">{kind}</span>}
      </p>
      <p className="mt-0.5 text-[11px] text-[#8BA2B9]">how far the water rises and falls between high and low tide{today !== null && today > 6 ? ", so the sea goes a long way out at low tide" : ""}</p>
      <div className="mt-3 flex h-16 items-end gap-1.5" role="list" aria-label="tide range this week">
        {week.map((r, i) => (
          <button key={i} role="listitem" data-testid={`tide-range-day-${i}`} onClick={() => onPick(i)} title={r !== null ? `${labels[i]}: about ${r.toFixed(1)} m` : labels[i]}
            className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className={`w-full max-w-[26px] rounded-t transition-colors ${i === day ? "bg-[#38BDF8]" : "bg-[#1E3A57] group-hover:bg-[#2B5278]"}`}
              style={{ height: r !== null ? `${Math.max(8, (r / max) * 100)}%` : "4%" }} />
            <span className={`font-mono text-[9px] ${i === day ? "text-[#7DD3FC]" : "text-[#577390]"}`}>{labels[i]}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-[10px] text-[#577390]">an ocean-model estimate. where tides are very large, like Jersey's, real spring ranges can be bigger, so check local tide tables before crossing to islands or reefs</p>
    </div>
  );
}
