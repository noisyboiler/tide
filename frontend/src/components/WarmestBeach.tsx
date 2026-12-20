import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Snowflake, Thermometer } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface Warm { slug: string | null; name: string; area: string; photo: string; water_temp: number; wave_height?: number | null; hazard?: string | null }

export function WarmestBeach({ className = "", cold = false }: { className?: string; cold?: boolean }) {
  const [d, setD] = useState<Warm | null>(null);
  useEffect(() => { api<Warm>(cold ? "/coldest-beach" : "/warmest-beach").then(setD).catch(() => {}); }, [cold]);
  if (!d?.slug) return null;
  const id = cold ? "coldest-beach" : "warmest-beach";
  return (
    <Link to={`/beach/${d.slug}`} data-testid={id} className={`${className} group flex overflow-hidden rounded-3xl border ${cold ? "border-[#7DD3FC]/30 hover:border-[#7DD3FC]/70" : "border-[#FB923C]/30 hover:border-[#FB923C]/70"} bg-[#070F18]/60 backdrop-blur-md transition-colors`}>
      <img src={mediaUrl(d.photo)} alt={d.name} loading="lazy" className="hidden w-40 shrink-0 object-cover transition-transform duration-700 group-hover:scale-105 sm:block" />
      <span className="flex min-w-0 flex-1 items-center gap-4 p-4">
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] ${cold ? "text-[#BAE6FD]" : "text-[#FDBA74]"}`}>{cold ? <Snowflake size={12} /> : <Thermometer size={12} />} {cold ? "coldest sea today" : "warmest sea today"}</span>
          <span className={`mt-1 block truncate font-display text-lg font-semibold ${cold ? "group-hover:text-[#E0F2FE]" : "group-hover:text-[#FED7AA]"}`}>{d.name}</span>
          <span className="block truncate font-mono text-[11px] text-[#8BA2B9]">{d.area}{d.wave_height != null ? ` · waves ${d.wave_height.toFixed(1)} m` : ""}</span>
          {d.hazard && <span data-testid={`${id}-hazard`} className="mt-1.5 flex items-start gap-1.5 text-[11px] text-[#FCA5A5]"><AlertTriangle size={12} className="mt-px shrink-0" /> {d.hazard}</span>}
        </span>
        <span data-testid={`${id}-temp`} className={`shrink-0 font-display text-4xl font-bold ${cold ? "text-[#7DD3FC]" : "text-[#FB923C]"}`}>{Math.round(d.water_temp)}°</span>
      </span>
    </Link>
  );
}
