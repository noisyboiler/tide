import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Sparkles } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface FunFact { slug: string; name: string; area?: string; fact: string; photo?: string | null }

export function FactOfTheDay({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<FunFact[]>([]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => { api<{ items: FunFact[] }>("/fun-facts?n=15").then((r) => setItems(r.items)).catch(() => {}); }, []);
  useEffect(() => {
    if (items.length < 2 || paused) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 12000);
    return () => clearInterval(t);
  }, [items.length, paused]);
  const d = items[i];
  if (!d) return null;
  return (
    <div data-testid="fun-fact-box" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      className={`${className} relative overflow-hidden rounded-3xl border border-[#FCD34D]/30 bg-[#070F18]/60 backdrop-blur-md`}>
      <Link key={d.slug + i} to={`/beach/${d.slug}`} data-testid="fun-fact-link" className="group flex animate-[fadeIn_0.6s_ease]">
        {d.photo && <span className="hidden w-40 shrink-0 overflow-hidden sm:block"><img src={mediaUrl(d.photo)} alt={d.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /></span>}
        <span className="min-w-0 p-4 pr-12">
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCD34D]"><Sparkles size={12} /> beach fun fact</span>
          <span data-testid="fun-fact-text" className="mt-1 block font-display text-base font-semibold leading-snug text-[#F0F9FF]">{d.fact}</span>
          <span className="mt-2 flex items-center gap-1 font-mono text-[11px] text-[#7DD3FC] group-hover:text-white">{d.name}{d.area ? ` · ${d.area.split(",").slice(-1)[0].trim()}` : ""} <ArrowRight size={12} className="transition-transform group-hover:translate-x-1" /></span>
        </span>
      </Link>
      {items.length > 1 && (
        <button data-testid="fun-fact-next" onClick={() => setI((x) => (x + 1) % items.length)} aria-label="Show another fun fact" title="another fact"
          className="absolute right-3 top-3 rounded-full p-1.5 text-[#8BA2B9] transition-colors hover:bg-[#102235] hover:text-[#FCD34D]"><RefreshCw size={13} /></button>
      )}
    </div>
  );
}
