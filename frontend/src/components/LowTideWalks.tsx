import { useEffect, useState } from "react";
import { Footprints, TriangleAlert } from "lucide-react";
import { api } from "../lib/api";
import { tidesFor } from "../lib/tides";

interface Walks { tidal_paths: number; places: { name: string; kind: string }[] }
interface Low { day: string; time: string; height: number }

const BIG_RANGE = 4;

export function LowTideWalks({ slug, lat, lon }: { slug: string; lat: number; lon: number }) {
  const [walks, setWalks] = useState<Walks | null>(null);
  const [low, setLow] = useState<Low | null>(null);
  const [maxRange, setMaxRange] = useState(0);
  useEffect(() => {
    setWalks(null);
    api<{ walks: Walks | null }>(`/beach-pages/${slug}/low-tide`).then((r) => setWalks(r.walks)).catch(() => {});
    Promise.all([0, 1, 2, 3, 4, 5, 6].map((d) => tidesFor(lat, lon, d))).then((ts) => {
      let best: Low | null = null, range = 0;
      ts.forEach((t) => {
        if (!t) return;
        const hs = t.levels.map((l) => l.height);
        if (hs.length) range = Math.max(range, Math.max(...hs) - Math.min(...hs));
        t.events.filter((e) => e.type === "low").forEach((e) => {
          if (!best || e.height < best.height) best = { day: new Date(`${t.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" }), time: e.time, height: e.height };
        });
      });
      setLow(best);
      setMaxRange(range);
    });
  }, [slug, lat, lon]);
  if (!walks || (!walks.tidal_paths && maxRange < BIG_RANGE)) return null;
  return (
    <section data-testid="low-tide-walks" className="rounded-2xl border border-[#FBBF24]/30 bg-[#0B1724]/80 p-5 backdrop-blur-md">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Footprints size={17} className="text-[#FBBF24]" /> low tide walks</h2>
      <p className="mt-1 text-xs text-[#C9DCEC]">
        {walks.tidal_paths > 0 ? `there ${walks.tidal_paths === 1 ? "is a path" : `are ${walks.tidal_paths} paths`} near here that only open at low tide.` : "the tide goes a long way out here."}
        {walks.places.length > 0 && " at the lowest spring tides these may become reachable on foot:"}
      </p>
      {walks.places.length > 0 && (
        <ul data-testid="low-tide-places" className="mt-2 flex flex-wrap gap-1.5">
          {walks.places.map((p) => <li key={p.name} className="rounded-full border border-[#1E3A57] bg-[#070F18]/70 px-2.5 py-1 text-xs">{p.name} <span className="font-mono text-[9px] text-[#577390]">{p.kind}</span></li>)}
        </ul>
      )}
      {low && <p data-testid="low-tide-lowest" className="mt-3 font-mono text-[11px] text-[#7DD3FC]">lowest tide this week: {low.day} at {low.time}</p>}
      <p className="mt-3 flex gap-2 rounded-xl bg-[#FBBF24]/10 px-3 py-2 text-[11px] leading-relaxed text-[#FDE68A]">
        <TriangleAlert size={14} className="mt-0.5 shrink-0" />
        tides come back in fast and can cut you off. check the official local tide table, go with someone who knows the route, and head back well before low water turns.
      </p>
    </section>
  );
}
