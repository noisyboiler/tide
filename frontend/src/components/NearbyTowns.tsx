import { useEffect, useState } from "react";
import { Building2, Navigation } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";
import { TownMarkets } from "./TownMarkets";

interface Town { name: string; kind: string; km: number; lat: number; lon: number; population?: number | null; summary?: string; url?: string | null; website?: string | null }

function TownCard({ t, i }: { t: Town; i: number }) {
  return (
    <li data-testid={`nearby-town-${i}`} className="rounded-2xl border border-[#1E3A57] bg-[#070F18]/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-base font-semibold">{t.name}</p>
          <p className="font-mono text-[10px] text-[#8BA2B9]">{t.kind} · {t.km} km{t.population ? ` · ${t.population.toLocaleString()} people` : ""}</p>
        </div>
        <a href={directionsUrl(t.lat, t.lon, t.name)} target="_blank" rel="noreferrer" aria-label={`Directions to ${t.name}`} data-testid={`nearby-town-directions-${i}`}
          className="shrink-0 rounded-full border border-[#1E3A57] p-2 text-[#7DD3FC] transition-colors hover:border-[#38BDF8]"><Navigation size={13} /></a>
      </div>
      {t.summary && <p className="mt-2 line-clamp-3 text-xs text-[#C9DCEC]">{t.summary}</p>}
      <p className="mt-2 flex gap-3 font-mono text-[10px]">
        {t.url && <a href={t.url} target="_blank" rel="noreferrer" data-testid={`nearby-town-wiki-${i}`} className="text-[#7DD3FC] hover:text-white">Wikipedia</a>}
        {t.website && <a href={t.website} target="_blank" rel="noreferrer" data-testid={`nearby-town-site-${i}`} className="text-[#7DD3FC] hover:text-white">website</a>}
      </p>
    </li>
  );
}

export function NearbyTowns({ slug, name }: { slug: string; name: string }) {
  const [items, setItems] = useState<Town[] | null>(null);
  useEffect(() => { setItems(null); api<{ items: Town[] }>(`/beach-pages/${slug}/towns`).then((r) => setItems(r.items)).catch(() => setItems([])); }, [slug]);
  if (!items?.length) return null;
  return (
    <section data-testid="nearby-towns" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]"><Building2 size={13} /> towns and villages near {name}</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">{items.map((t, i) => <TownCard key={`${t.name}${t.lat}`} t={t} i={i} />)}</ul>
      <TownMarkets slug={slug} />
      <p className="mt-3 text-[10px] text-[#577390]">places from OpenStreetMap, descriptions from Wikipedia. straight-line distances</p>
    </section>
  );
}
