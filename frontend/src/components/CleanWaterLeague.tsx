import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { api } from "../lib/api";

interface Row { slug: string; name: string; area: string; official: string; country: string; years: number[]; source: string; url: string | null }

export function CleanWaterLeague({ className = "" }: { className?: string }) {
  const [d, setD] = useState<{ items: Row[]; total_clean: number } | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { api<{ items: Row[]; total_clean: number }>("/water-league?kind=clean").then(setD).catch(() => {}); }, []);
  if (!d?.items.length) return null;
  return (
    <section data-testid="clean-water-league" className={`${className} rounded-3xl border border-[#4ADE80]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#86EFAC]"><Sparkles size={12} /> cleanest water</h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">beaches officially rated excellent four years running</p>
      <ol className="mt-3">{d.items.slice(0, all ? 20 : 10).map((r, i) => (
        <li key={r.slug} className="py-1">
          <Link to={`/beach/${r.slug}`} data-testid={`clean-water-row-${i}`} className="group flex items-baseline gap-3">
            <span className="w-5 shrink-0 font-mono text-xs text-[#4ADE80]">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="text-sm font-semibold group-hover:text-[#86EFAC]">{r.name}</span> <span className="text-xs text-[#8BA2B9]">· {r.country}</span>
              <span className="block font-mono text-[10px] text-[#8BA2B9]">{r.official.toLowerCase() !== r.name.toLowerCase() ? `${r.official} · ` : ""}excellent {Math.min(...r.years)}–{Math.max(...r.years)}</span>
            </span>
            <span className="flex gap-0.5">{r.years.map((y) => <span key={y} className="h-2 w-2 rounded-full bg-[#4ADE80]" title={`${y} excellent`} />)}</span>
          </Link>
        </li>
      ))}</ol>
      {d.items.length > 10 && <button data-testid="clean-water-toggle" onClick={() => setAll(!all)} className="mt-1 font-mono text-[11px] text-[#86EFAC] hover:underline">{all ? "show top 10" : `show all ${d.items.length}`}</button>}
      <p className="mt-2 text-[10px] text-[#577390]">{d.total_clean.toLocaleString()} bathing waters rated excellent four years running. ratings from the European Environment Agency (CC BY 4.0) and EPA Ireland. England, Wales and Scotland publish fewer past years, so they are not ranked here yet</p>
    </section>
  );
}
