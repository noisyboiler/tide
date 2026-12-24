import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Waves } from "lucide-react";
import { api } from "../lib/api";

interface Swell { slug: string; name: string; area: string; wave: number; date: string; period: number | null }

const when = (d: string) => {
  const t = new Date(`${d}T12:00:00`), today = new Date();
  const diff = Math.round((t.getTime() - new Date(today.toDateString()).getTime()) / 86400000);
  return diff <= 0 ? "today" : diff === 1 ? "tomorrow" : t.toLocaleDateString([], { weekday: "long" });
};

export function BigSwells({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Swell[]>([]);
  useEffect(() => { api<{ items: Swell[] }>("/big-swells").then((r) => setItems(r.items || [])).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section data-testid="big-swells" className={`${className} rounded-3xl border border-[#F97316]/40 bg-[#1A0F08]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FDBA74]"><Waves size={12} /> big swell alerts this week</h2>
      <ol className="mt-3 space-y-1">{items.slice(0, 8).map((s, i) => (
        <li key={s.slug}><Link to={`/beach/${s.slug}`} data-testid={`big-swell-${i}`} className="group flex items-baseline gap-3 py-0.5">
          <span className="w-12 shrink-0 font-mono text-sm font-bold text-[#FB923C]">{s.wave} m</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm group-hover:text-[#FDBA74]">{s.name}</span>
            <span className="block truncate text-[11px] text-[#8BA2B9]">{s.area.split(",").slice(-2).join(",").trim()}</span></span>
          <span className="shrink-0 font-mono text-[11px] text-[#FDBA74]">{when(s.date)}{s.period ? ` · ${s.period}s` : ""}</span>
        </Link></li>
      ))}</ol>
      <p className="mt-2 text-[10px] text-[#8A6A55]">waves of 4 m or more forecast by Open-Meteo. dangerous for swimming, stay well back from the water</p>
    </section>
  );
}
