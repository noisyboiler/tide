import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { api } from "../lib/api";

interface Spot { name: string; slug?: string; km: number | null; photo?: string }

export function NaturistNearby({ slug, lat, lon }: { slug: string; lat: number; lon: number }) {
  const [items, setItems] = useState<Spot[] | null>(null);
  useEffect(() => {
    setItems(null);
    api<{ items: Spot[] }>(`/naturist-beaches?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`)
      .then((r) => setItems(r.items.filter((s) => s.slug && s.slug !== slug).slice(0, 8))).catch(() => setItems([]));
  }, [slug, lat, lon]);
  if (items !== null && !items.length) return null;
  return (
    <section data-testid="naturist-nearby" className="mt-12">
      <h2 className="font-display text-lg font-semibold">naturist beaches nearby</h2>
      <div className="mt-4 flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">
        {items === null
          ? [0, 1, 2, 3].map((i) => <div key={i} className="h-[72px] w-56 shrink-0 animate-pulse rounded-2xl bg-[#0B1724]" />)
          : items.map((n) => (
            <Link key={n.slug} to={`/beach/${n.slug}`} data-testid={`naturist-nearby-${n.slug}`}
              className="group flex w-64 shrink-0 items-center gap-3 rounded-2xl border border-[#FDBA74]/30 bg-[#0B1724]/80 px-3 py-3 transition-colors hover:border-[#FDBA74]">
              {n.photo ? <img src={n.photo} alt={n.name} loading="lazy" className="h-11 w-14 shrink-0 rounded-lg object-cover" />
                : <span className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg bg-[#FDBA74]/15 font-mono text-xs font-bold text-[#FDBA74]">N</span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold group-hover:text-[#FDBA74]">{n.name}</span>
                {n.km != null && <span className="font-mono text-[10px] text-[#8BA2B9]">{n.km} km</span>}
              </span>
              <ArrowRight size={14} className="shrink-0 text-[#FDBA74] transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
      </div>
    </section>
  );
}
