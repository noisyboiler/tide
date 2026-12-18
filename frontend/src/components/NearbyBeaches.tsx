import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, TreePalm } from "lucide-react";
import { api } from "../lib/api";

interface Near { slug: string; name: string; area: string; km: number; wave_height?: number | null; rating?: "calm" | "choppy" | "rough" | null }

const BADGE = { calm: "bg-[#34D399]/15 text-[#6EE7B7] border-[#34D399]/40", choppy: "bg-[#FBBF24]/15 text-[#FCD34D] border-[#FBBF24]/40", rough: "bg-[#FF6B6B]/15 text-[#FCA5A5] border-[#FF6B6B]/40" };

export function NearbyBeaches({ slug }: { slug: string }) {
  const [items, setItems] = useState<Near[] | null>(null);
  useEffect(() => {
    setItems(null);
    api<{ items: Near[] }>(`/beach-pages/${slug}/nearby`).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [slug]);
  if (items !== null && !items.length) return null;
  return (
    <section data-testid="nearby-beaches" className="mt-12">
      <h2 className="font-display text-lg font-semibold">beaches nearby</h2>
      <div className="mt-4 flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">
        {items === null
          ? [0, 1, 2, 3].map((i) => <div key={i} className="h-[72px] w-56 shrink-0 animate-pulse rounded-2xl bg-[#0B1724]" />)
          : items.map((n, i) => (
            <Link key={n.slug} to={`/beach/${n.slug}`} data-testid={`nearby-beach-${n.slug}`} style={{ animationDelay: `${i * 50}ms` }}
              className="tide-rise group flex w-60 shrink-0 items-center gap-3 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/80 px-4 py-3 transition-colors hover:border-[#38BDF8]">
              <TreePalm size={16} className="shrink-0 text-[#38BDF8]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold group-hover:text-[#7DD3FC]">{n.name}</span>
                <span className="flex items-center gap-2 font-mono text-[10px] text-[#8BA2B9]">
                  {n.km} km
                  {n.rating && <span data-testid={`nearby-rating-${n.slug}`} title={`waves ${n.wave_height} m`} className={`rounded-full border px-1.5 py-px ${BADGE[n.rating]}`}>{n.rating} · {n.wave_height?.toFixed(1)} m</span>}
                </span>
              </span>
              <ArrowRight size={14} className="shrink-0 text-[#7DD3FC] transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
      </div>
    </section>
  );
}
