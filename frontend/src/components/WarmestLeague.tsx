import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Thermometer } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface Row { slug: string; name: string; area: string; photo: string; water_temp: number; wave_height?: number | null }

export function WarmestLeague({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Row[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => { api<{ items: Row[] }>("/warmest-league").then((r) => setItems(r.items || [])).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="warmest-league" className={`${className} rounded-3xl border border-[#FB923C]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]"><Thermometer size={12} /> warmest water today</h2>
      <ol className="mt-3">{items.slice(0, all ? 20 : 10).map((r, i) => (
        <li key={r.slug} className="py-1">
          <Link to={`/beach/${r.slug}`} data-testid={`warmest-row-${i}`} className="group flex items-center gap-3">
            <span className="w-5 shrink-0 font-mono text-xs text-[#FB923C]">{i + 1}</span>
            <img src={mediaUrl(r.photo)} alt={r.name} loading="lazy" className="h-9 w-12 shrink-0 rounded-md object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold group-hover:text-[#FED7AA]">{r.name}</span>
              <span className="block truncate font-mono text-[10px] text-[#8BA2B9]">{r.area.split(",").slice(-2).join(",").trim()}{r.wave_height != null ? ` · waves ${r.wave_height.toFixed(1)} m` : ""}</span>
            </span>
            <span data-testid={`warmest-temp-${i}`} className="font-display text-xl font-bold text-[#FB923C]">{r.water_temp.toFixed(1)}°</span>
          </Link>
        </li>
      ))}</ol>
      {items.length > 10 && <button data-testid="warmest-toggle" onClick={() => setAll(!all)} className="mt-1 font-mono text-[11px] text-[#FDBA74] hover:underline">{all ? "show top 10" : `show all ${items.length}`}</button>}
      <p className="mt-2 text-[10px] text-[#577390]">sea surface temperature forecast for today from Open-Meteo (CC BY 4.0), at most two beaches per country</p>
    </section>
  );
}
