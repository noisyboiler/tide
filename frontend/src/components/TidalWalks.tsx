import { useEffect, useState } from "react";
import { ExternalLink, Footprints, TriangleAlert } from "lucide-react";
import { tidesFor } from "../lib/tides";
import { kmBetween } from "../lib/geo";
import { TIDAL_WALKS, TidalWalk } from "../lib/tidalWalks";

interface Window { day: string; low: string; open: string; close: string; dark: boolean }

const shift = (hhmm: string, hours: number) => {
  const [h, m] = hhmm.split(":").map(Number);
  const t = ((h * 60 + m + hours * 60) % 1440 + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.round(t % 60)).padStart(2, "0")}`;
};

export const walksNear = (lat: number, lon: number, km = 4) => TIDAL_WALKS.filter((w) => kmBetween([lat, lon], [w.lat, w.lon]) <= km);

function useWindows(w: TidalWalk) {
  const [wins, setWins] = useState<Window[] | null>(null);
  useEffect(() => {
    Promise.all([0, 1, 2, 3, 4, 5, 6].map((d) => tidesFor(w.lat, w.lon, d))).then((ts) => {
      const out: Window[] = [];
      ts.forEach((t) => t?.events.filter((e) => e.type === "low").forEach((e) => {
        const day = new Date(`${t.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
        const dark = !!(t.sunrise && t.sunset && (e.time < t.sunrise || e.time > t.sunset));
        out.push({ day, low: e.time, open: shift(e.time, -w.each_side), close: shift(e.time, w.each_side), dark });
      }));
      setWins(out);
    });
  }, [w]);
  return wins;
}

export function TidalWalkCard({ w }: { w: TidalWalk }) {
  const wins = useWindows(w);
  return (
    <article data-testid={`tidal-walk-${w.id}`} className="rounded-2xl border border-[#38BDF8]/30 bg-[#0B1724]/80 p-5 backdrop-blur-md">
      <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]">tidal walk · from {w.from}</p>
      <h3 className="mt-1 flex items-center gap-2 font-display text-xl font-semibold"><Footprints size={18} className="text-[#38BDF8]" /> {w.name}</h3>
      <p className="mt-1 text-xs text-[#C9DCEC]">{w.about}. {w.distance}.</p>
      <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#8BA2B9]">likely crossing windows, about {w.each_side} h either side of low tide</p>
      {wins === null ? <div className="mt-2 h-16 animate-pulse rounded-xl bg-[#102235]" /> : wins.length === 0 ? <p className="mt-2 text-xs text-[#8BA2B9]">tide times are out of reach right now</p> : (
        <ul data-testid={`tidal-walk-${w.id}-windows`} className="mt-2 grid gap-1 sm:grid-cols-2">
          {wins.slice(0, 10).map((x) => (
            <li key={`${x.day}-${x.low}`} className={`flex items-center justify-between rounded-lg px-3 py-1.5 font-mono text-[11px] ${x.dark ? "bg-[#070F18]/60 text-[#577390]" : "bg-[#102235]/70 text-[#E0F2FE]"}`}>
              <span>{x.day}</span>
              <span>{x.open}–{x.close} <span className="text-[#577390]">· low {x.low}{x.dark ? " · dark" : ""}</span></span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 flex gap-2 rounded-xl bg-[#FBBF24]/10 px-3 py-2 text-[11px] leading-relaxed text-[#FDE68A]">
        <TriangleAlert size={14} className="mt-0.5 shrink-0" />
        these windows are estimates from a tide model, not official times. {w.rule}. always check the official times and never cross in the dark or once water is over the path.
      </p>
      <a href={w.official} target="_blank" rel="noreferrer" data-testid={`tidal-walk-${w.id}-official`} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#7DD3FC] hover:underline">
        {w.official_label} <ExternalLink size={12} />
      </a>
    </article>
  );
}
