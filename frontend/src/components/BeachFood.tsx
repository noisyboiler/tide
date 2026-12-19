import { useEffect, useState } from "react";
import { Beer, Coffee, ExternalLink, IceCreamCone, Navigation, Sandwich, UtensilsCrossed, Wine } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";

interface Place { name: string; kind: string; lat: number; lon: number; km: number; website?: string | null; cuisine?: string | null; hours?: string | null; outdoor?: boolean }

const ICONS: Record<string, typeof Beer> = { pub: Beer, bar: Wine, "café": Coffee, restaurant: UtensilsCrossed, takeaway: Sandwich, "ice cream": IceCreamCone };
const walk = (km: number) => Math.max(1, Math.round((km * 1.3) / 4.8 * 60));
const lookUp = (p: Place, town: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.name, town].filter(Boolean).join(", "))}`;

function Row({ p, i, town }: { p: Place; i: number; town: string }) {
  const Icon = ICONS[p.kind] || UtensilsCrossed;
  return (
    <li className="flex items-center gap-3 rounded-xl border border-[#1E3A57] bg-[#070F18]/60 px-3 py-2">
      <Icon size={16} className="shrink-0 text-[#FDBA74]" />
      <a href={p.website || lookUp(p, town)} target="_blank" rel="noreferrer" data-testid={`beach-food-link-${i}`} className="group min-w-0 flex-1">
        <span className="flex items-center gap-1 truncate text-sm group-hover:text-[#7DD3FC]">{p.name} <ExternalLink size={10} className="shrink-0 text-[#577390]" /></span>
        <span className="block truncate font-mono text-[10px] text-[#8BA2B9]">{[p.kind, p.cuisine, `${walk(p.km)} min walk`, p.outdoor ? "outdoor seats" : null, p.website ? "website" : "reviews and menu"].filter(Boolean).join(" · ")}</span>
      </a>
      <a href={directionsUrl(p.lat, p.lon, p.name)} target="_blank" rel="noreferrer" aria-label={`Directions to ${p.name}`} data-testid={`beach-food-directions-${i}`}
        className="shrink-0 rounded-full p-1.5 text-[#577390] transition-colors hover:bg-[#102235] hover:text-[#7DD3FC]"><Navigation size={13} /></a>
    </li>
  );
}

export function BeachFood({ slug, name, area }: { slug: string; name: string; area: string }) {
  const town = area.split(",")[0]?.trim() || "";
  const [items, setItems] = useState<Place[] | null | undefined>(undefined);
  useEffect(() => { setItems(undefined); api<{ items: Place[] }>(`/beach-pages/${slug}/food`).then((r) => setItems(r.items)).catch(() => setItems(null)); }, [slug]);
  if (items === null) return null;
  return (
    <section data-testid="beach-food" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#FDBA74]">pubs, cafés and restaurants near {name}</h2>
      {items === undefined ? <div className="mt-4 h-16 animate-pulse rounded-xl bg-[#102235]" />
        : items.length ? <ul className="mt-4 grid gap-2 sm:grid-cols-2">{items.map((p, i) => <Row key={`${p.lat},${p.lon}`} p={p} i={i} town={town} />)}</ul>
        : <p data-testid="beach-food-none" className="mt-3 text-xs text-[#8BA2B9]">no pubs, cafés or restaurants are mapped within a short walk. bring a picnic</p>}
      <p className="mt-3 text-[10px] text-[#577390]">within about 900 m, from OpenStreetMap. opening hours change, so check before you go</p>
    </section>
  );
}
