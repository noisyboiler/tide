import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Ruler } from "lucide-react";
import { api } from "../lib/api";

interface Row { country: string; km: number; slug: string | null; beaches: number }
interface Data { items: Row[]; source: string; source_url: string; license: string }

export function CoastlineLeague({ className = "" }: { className?: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { api<Data>("/coastline-league").then(setD).catch(() => {}); }, []);
  if (!d?.items.length) return null;
  const top = d.items[0].km;
  return (
    <section data-testid="coastline-league" className={`${className} rounded-3xl border border-[#38BDF8]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#7DD3FC]"><Ruler size={12} /> longest coastlines</h2>
      <ol className="mt-3">{d.items.slice(0, all ? 20 : 10).map((r, i) => {
        const inner = <>
          <span className="w-5 shrink-0 font-mono text-xs text-[#7DD3FC]">{i + 1}</span>
          <span className="min-w-0 flex-1 text-sm group-hover:text-[#BAE6FD]">{r.country}{r.beaches > 0 && <span className="text-xs text-[#8BA2B9]"> · {r.beaches.toLocaleString()} beaches on Tide</span>}
            <span className="mt-0.5 block h-1 rounded-full bg-[#38BDF8]/70" style={{ width: `${Math.max(3, (r.km / top) * 100)}%` }} /></span>
          <span className="font-mono text-xs text-[#BAE6FD]">{r.km.toLocaleString()} km</span>
        </>;
        return <li key={r.country} className="py-1">{r.slug
          ? <Link to={`/beaches/${r.slug}`} data-testid={`coastline-row-${i}`} className="group flex items-baseline gap-3">{inner}</Link>
          : <span data-testid={`coastline-row-${i}`} className="flex items-baseline gap-3">{inner}</span>}</li>;
      })}</ol>
      <button data-testid="coastline-toggle" onClick={() => setAll(!all)} className="mt-1 font-mono text-[11px] text-[#7DD3FC] hover:underline">{all ? "show top 10" : "show all 20"}</button>
      <p className="mt-2 text-[10px] text-[#577390]">coastline lengths from the <a href={d.source_url} target="_blank" rel="noreferrer" className="hover:text-white hover:underline">{d.source}</a> ({d.license.toLowerCase()}). lengths change a lot with how finely a coast is measured</p>
    </section>
  );
}
