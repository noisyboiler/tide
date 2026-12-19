import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Waves } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface Spot { slug: string; name: string; area: string; wave_height?: number | null; wave_period?: number | null; score: number; call: string; photo?: string | null }

const TONE: Record<number, string> = { 5: "bg-[#34D399] text-[#052E1F]", 4: "bg-[#38BDF8] text-[#04203A]", 3: "bg-[#FF6B6B] text-[#2A0606]", 2: "bg-[#1E3A57] text-[#C9DCEC]", 1: "bg-[#1E3A57] text-[#8BA2B9]", 0: "bg-[#1E3A57] text-[#8BA2B9]" };

function SpotRow({ s, i }: { s: Spot; i: number }) {
  return (
    <li>
      <Link to={`/beach/${s.slug}`} data-testid={`surf-classic-${i}`} className="group flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-[#0B1724]">
        {s.photo ? <img src={mediaUrl(s.photo)} alt={s.name} loading="lazy" className="h-11 w-14 shrink-0 rounded-lg object-cover" /> : <span className="h-11 w-14 shrink-0 rounded-lg bg-gradient-to-b from-[#0E3A5C] to-[#155E75]" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold group-hover:text-[#7DD3FC]">{s.name}</span>
          <span className="block truncate font-mono text-[10px] text-[#8BA2B9]">{s.area.split(",").slice(-1)[0].trim()}{s.wave_height != null ? ` · ${s.wave_height.toFixed(1)} m${s.wave_period ? ` @ ${Math.round(s.wave_period)} s` : ""}` : ""}</span>
        </span>
        <span data-testid={`surf-classic-call-${i}`} className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${TONE[s.score]}`}>{s.call}</span>
      </Link>
    </li>
  );
}

export function SurfClassics({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Spot[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => { api<{ items: Spot[] }>("/surf-classics").then((r) => setItems(r.items)).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="surf-classics" className={`${className} rounded-3xl border border-[#38BDF8]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><Waves size={12} /> best surfing beaches</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">world-famous breaks, ordered by how they look right now</p>
      <ul className="mt-3 space-y-0.5">{(all ? items : items.slice(0, 8)).map((s, i) => <SpotRow key={s.slug} s={s} i={i} />)}</ul>
      {items.length > 8 && (
        <button data-testid="surf-classics-toggle" onClick={() => setAll((v) => !v)} className="mt-2 flex items-center gap-1 font-mono text-[11px] text-[#7DD3FC] hover:text-white">
          <ChevronDown size={13} className={`transition-transform ${all ? "rotate-180" : ""}`} /> {all ? "show fewer" : `show all ${items.length} breaks`}
        </button>
      )}
      <p className="mt-2 text-[9px] text-[#577390]">from offshore sea forecasts, not a surf report. reefs and big swells are for experienced surfers only</p>
    </section>
  );
}
