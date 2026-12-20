import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Snowflake } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface Spot { slug: string; name: string; area: string; water_temp: number | null; note: string; photo?: string | null }

function SpotRow({ s, i }: { s: Spot; i: number }) {
  return (
    <li>
      <Link to={`/beach/${s.slug}`} data-testid={`ice-swim-${i}`} className="group flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-[#0B1724]">
        {s.photo ? <img src={mediaUrl(s.photo)} alt={s.name} loading="lazy" className="h-11 w-14 shrink-0 rounded-lg object-cover" /> : <span className="h-11 w-14 shrink-0 rounded-lg bg-gradient-to-b from-[#BAE6FD]/40 to-[#0E3A5C]" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold group-hover:text-[#BAE6FD]">{s.name} <span className="font-mono text-[10px] font-normal text-[#8BA2B9]">· {s.area.split(",").slice(-1)[0].trim()}</span></span>
          <span className="block truncate text-[11px] text-[#C9DCEC]">{s.note}</span>
        </span>
        <span className="shrink-0 font-display text-xl font-bold text-[#7DD3FC]">{s.water_temp != null ? `${Math.round(s.water_temp)}°` : "–"}</span>
      </Link>
    </li>
  );
}

export function IceSwimClub({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Spot[]>([]);
  useEffect(() => { api<{ items: Spot[] }>("/ice-swims").then((r) => setItems(r.items)).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="ice-swim-club" className={`${className} rounded-3xl border border-[#BAE6FD]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#BAE6FD]"><Snowflake size={12} /> brave the cold</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">famous winter swimming beaches, coldest sea first</p>
      <ul className="mt-3 space-y-0.5">{items.map((s, i) => <SpotRow key={s.slug} s={s} i={i} />)}</ul>
      <p className="mt-2 text-[9px] text-[#577390]">cold water shock is dangerous. go with a club, get in slowly, keep dips short and warm up straight after</p>
    </section>
  );
}
