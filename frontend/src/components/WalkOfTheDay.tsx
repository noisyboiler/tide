import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Footprints } from "lucide-react";
import { api, mediaUrl } from "../lib/api";
import { useLowTide, WalkRoute } from "./BeachWalks";

interface Daily { slug: string | null; name: string; area?: string; lat: number; lon: number; route: WalkRoute; more: number; photo?: string | null }

function Body({ d }: { d: Daily }) {
  const low = useLowTide(d.lat, d.lon);
  return (
    <div data-testid="walk-of-the-day" className="flex overflow-hidden rounded-3xl border border-[#A3E635]/30 bg-[#070F18]/60 backdrop-blur-md">
      {d.photo && <Link to={`/beach/${d.slug}`} className="hidden w-40 shrink-0 sm:block"><img src={mediaUrl(d.photo)} alt={d.name} loading="lazy" className="h-full w-full object-cover" /></Link>}
      <div className="min-w-0 p-4">
        <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#A3E635]"><Footprints size={12} /> walk of the day</p>
        <a href={d.route.url} target="_blank" rel="noreferrer" data-testid="walk-of-the-day-route" className="mt-1 block font-display text-lg font-semibold leading-snug hover:text-[#D9F99D]">{d.route.name}</a>
        <p className="font-mono text-[11px] text-[#C9DCEC]">{d.route.kind}{d.route.km ? ` · ${d.route.km} km` : ""}{low ? ` · low tide ${low}` : ""}</p>
        <Link to={`/beach/${d.slug}`} data-testid="walk-of-the-day-beach" className="mt-2 block truncate font-mono text-[11px] text-[#7DD3FC] hover:text-white">from {d.name}{d.area ? ` · ${d.area.split(",").slice(-1)[0].trim()}` : ""} →</Link>
      </div>
    </div>
  );
}

export function WalkOfTheDay({ className = "" }: { className?: string }) {
  const [d, setD] = useState<Daily | null>(null);
  useEffect(() => { api<Daily>("/walk-of-the-day").then(setD).catch(() => {}); }, []);
  return d?.slug ? <div className={className}><Body d={d} /></div> : null;
}
