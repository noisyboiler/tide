import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mountain } from "lucide-react";
import { api } from "../lib/api";

interface Lake { name: string; slug: string; km2: number; beaches: number }

export function LakeLeague({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<Lake[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => { api<{ items: Lake[] }>("/lakes").then((r) => setItems(r.items || [])).catch(() => {}); }, []);
  if (!items.length) return null;
  const top = Math.max(...items.map((l) => l.beaches), 1);
  return (
    <section data-testid="lake-league" className={`${className} rounded-3xl border border-[#4ADE80]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <h2 className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#86EFAC]"><Mountain size={12} /> great lakes, most beaches</h2>
      <ol className="mt-3">{items.slice(0, all ? items.length : 10).map((l, i) => (
        <li key={l.slug} className="py-1">
          <Link to={`/lakes/${l.slug}`} data-testid={`lake-league-row-${i}`} className="group flex items-baseline gap-3">
            <span className="w-5 shrink-0 font-mono text-xs text-[#4ADE80]">{i + 1}</span>
            <span className="min-w-0 flex-1 text-sm group-hover:text-[#86EFAC]">{l.name} <span className="text-xs text-[#8BA2B9]">· {l.km2.toLocaleString()} km²</span>
              <span className="mt-0.5 block h-1 rounded-full bg-[#4ADE80]/70" style={{ width: `${Math.max(3, (l.beaches / top) * 100)}%` }} /></span>
            <span className="font-mono text-xs text-[#86EFAC]">{l.beaches.toLocaleString()}</span>
          </Link>
        </li>
      ))}</ol>
      {items.length > 10 && <button data-testid="lake-league-toggle" onClick={() => setAll(!all)} className="mt-1 min-h-9 font-mono text-[11px] text-[#86EFAC] hover:underline">{all ? "show top 10" : `show all ${items.length} lakes`}</button>}
      <p className="mt-2 text-[10px] text-[#577390]">beaches on Tide around each lake, from OpenStreetMap (ODbL). lake areas are approximate</p>
    </section>
  );
}
