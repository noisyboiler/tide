import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Footprints, Map, Route } from "lucide-react";
import { api } from "../lib/api";
import { tidesFor } from "../lib/tides";

export interface WalkRoute { name: string; kind: string; km?: number | null; about?: string | null; url: string; website?: string | null }
interface Path { name: string; kind: string; url: string }

export function useLowTide(lat: number, lon: number) {
  const [low, setLow] = useState<string | null>(null);
  useEffect(() => {
    const lows = (t: Awaited<ReturnType<typeof tidesFor>>) => (t?.events || []).filter((e) => e.type === "low");
    const work = () => tidesFor(lat, lon, 0).then((t) => {
      const now = new Date(Date.now() + (t?.utc_offset_seconds ?? 0) * 1000).toISOString().slice(11, 16);
      const next = lows(t).find((e) => e.time >= now);
      if (next) setLow(next.time);
      else tidesFor(lat, lon, 1).then((t2) => { const first = lows(t2)[0]; setLow(first ? `${first.time} tomorrow` : null); });
    });
    work();
    const iv = setInterval(work, 10 * 60 * 1000);
    return () => clearInterval(iv);
  }, [lat, lon]);
  return low;
}

const routeId = (url: string) => url.split("id=")[1];

export const RouteRow = ({ r, i, at }: { r: WalkRoute; i: number; at?: [number, number] }) => (
  <li className="flex items-start gap-3 rounded-xl border border-[#1E3A57] bg-[#070F18]/60 p-3">
    <Route size={15} className="mt-0.5 shrink-0 text-[#A3E635]" />
    <span className="min-w-0 flex-1">
      <a href={r.url} target="_blank" rel="noreferrer" data-testid={`beach-walk-${i}`} className="block text-sm font-semibold hover:text-[#BEF264]">{r.name}</a>
      <span className="block font-mono text-[10px] text-[#8BA2B9]">{r.kind}{r.km ? ` · ${r.km} km` : ""}{r.about ? ` · ${r.about.slice(0, 90)}` : ""}</span>
    </span>
    {at && (
      <Link to={`/map?lat=${at[0].toFixed(4)}&lon=${at[1].toFixed(4)}&z=13&route=${routeId(r.url)}`} data-testid={`beach-walk-map-${i}`}
        className="flex shrink-0 items-center gap-1 rounded-full bg-[#A3E635] px-2.5 py-1 font-mono text-[10px] font-semibold text-[#1A2E05] hover:bg-[#BEF264]"><Map size={11} /> on map</Link>
    )}
    <a href={r.url} target="_blank" rel="noreferrer" className="shrink-0 rounded-full border border-[#A3E635]/40 px-2.5 py-1 font-mono text-[10px] text-[#D9F99D] hover:bg-[#A3E635]/15">details</a>
  </li>
);

export function BeachWalks({ slug, name, lat, lon }: { slug: string; name: string; lat: number; lon: number }) {
  const [d, setD] = useState<{ routes: WalkRoute[]; paths: Path[] } | null | undefined>(undefined);
  const low = useLowTide(lat, lon);
  useEffect(() => { setD(undefined); api<{ routes: WalkRoute[]; paths: Path[] }>(`/beach-pages/${slug}/walks`).then(setD).catch(() => setD(null)); }, [slug]);
  if (!d || (!d.routes.length && !d.paths.length)) return null;
  return (
    <section data-testid="beach-walks" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#A3E635]"><Footprints size={13} /> walks from {name}</h2>
      {low && <p data-testid="beach-walks-low-tide" className="mt-2 text-xs text-[#C9DCEC]">best along the shore around low tide, next at {low}. check the tide before rounding headlands</p>}
      {d.routes.length > 0 && <ul className="mt-4 space-y-2">{d.routes.map((r, i) => <RouteRow key={r.url} r={r} i={i} at={[lat, lon]} />)}</ul>}
      {d.paths.length > 0 && (
        <p className="mt-3 text-xs text-[#8BA2B9]">paths nearby: {d.paths.map((p, i) => <span key={p.url}>{i ? ", " : ""}<a href={p.url} target="_blank" rel="noreferrer" data-testid={`beach-path-${i}`} className="text-[#C9DCEC] hover:text-white">{p.name}</a></span>)}</p>
      )}
      <p className="mt-3 text-[10px] text-[#577390]">walking routes from OpenStreetMap via Waymarked Trails. paths can close or erode, follow local signs</p>
    </section>
  );
}
