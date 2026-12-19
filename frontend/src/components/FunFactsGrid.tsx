import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Shuffle, Sparkles } from "lucide-react";
import { api, mediaUrl } from "../lib/api";

interface FunFact { slug: string; name: string; area?: string; fact: string; photo?: string | null }

function FactCard({ f, i }: { f: FunFact; i: number }) {
  return (
    <Link to={`/beach/${f.slug}`} data-testid={`fun-facts-card-${i}`} style={{ animationDelay: `${i * 60}ms` }}
      className="group flex animate-[fadeIn_0.5s_ease_both] gap-3 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/70 p-3 transition-colors hover:border-[#FCD34D]/60">
      {f.photo && <img src={mediaUrl(f.photo)} alt={f.name} loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" />}
      <span className="min-w-0">
        <span className="line-clamp-3 text-[13px] text-[#E0F2FE]">{f.fact}</span>
        <span className="mt-1 block truncate font-mono text-[10px] text-[#7DD3FC] group-hover:text-white">{f.name}{f.area ? ` · ${f.area.split(",").slice(-1)[0].trim()}` : ""} →</span>
      </span>
    </Link>
  );
}

export function FunFactsGrid({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<FunFact[] | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => { api<{ items: FunFact[] }>("/fun-facts?n=6").then((r) => setItems(r.items)).catch(() => setItems([])); }, [round]);
  if (!items?.length) return null;
  return (
    <section data-testid="fun-facts-grid" className={`${className} rounded-3xl border border-[#FCD34D]/25 bg-[#070F18]/60 p-4 backdrop-blur-md`}>
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FCD34D]"><Sparkles size={12} /> fun facts from beaches</h2>
        <button data-testid="fun-facts-shuffle" onClick={() => setRound((r) => r + 1)} className="flex items-center gap-1 font-mono text-[11px] text-[#8BA2B9] transition-colors hover:text-[#FCD34D]">
          <Shuffle size={12} /> more facts
        </button>
      </div>
      <div key={round} className="mt-3 grid gap-2 sm:grid-cols-2">{items.map((f, i) => <FactCard key={f.slug} f={f} i={i} />)}</div>
    </section>
  );
}
