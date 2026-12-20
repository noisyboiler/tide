import { useEffect, useState } from "react";
import { Beer, Coffee, ExternalLink, Globe, IceCreamCone, Navigation, Sandwich, Search, UtensilsCrossed, Wine } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";
import { openNow } from "../lib/openNow";
import { useWeather } from "../lib/weather";
import { SunsetDrinks } from "./SunsetDrinks";

interface Place { name: string; kind: string; lat: number; lon: number; km: number; website?: string | null; cuisine?: string | null; hours?: string | null; outdoor?: boolean }

const ICONS: Record<string, typeof Beer> = { pub: Beer, bar: Wine, "café": Coffee, restaurant: UtensilsCrossed, takeaway: Sandwich, "ice cream": IceCreamCone };
const walk = (km: number) => Math.max(1, Math.round((km * 1.3) / 4.8 * 60));
const lookUp = (p: Place, town: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.name, town].filter(Boolean).join(", "))}`;

const webSearch = (p: Place, town: string) => `https://www.google.com/search?q=${encodeURIComponent([p.name, town, p.kind].filter(Boolean).join(" "))}`;
const pill = "inline-flex items-center gap-1 rounded-full border border-[#1E3A57] px-2.5 py-1 font-mono text-[10px] text-[#C9DCEC] transition-colors hover:border-[#38BDF8] hover:text-white";

export function OpenTag({ hours, offset, testId }: { hours?: string | null; offset?: number; testId: string }) {
  const st = openNow(hours, offset);
  if (!st) return null;
  return <span data-testid={testId} title={hours || ""} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] ${st.open ? "bg-[#34D399]/15 text-[#6EE7B7]" : "bg-[#FF6B6B]/10 text-[#FCA5A5]"}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${st.open ? "bg-[#34D399]" : "bg-[#FF6B6B]"}`} />{st.text}</span>;
}

function Row({ p, i, town, offset }: { p: Place; i: number; town: string; offset?: number }) {
  const Icon = ICONS[p.kind] || UtensilsCrossed;
  return (
    <li className="flex min-w-0 items-start gap-3 rounded-xl border border-[#1E3A57] bg-[#070F18]/60 px-3 py-2.5">
      <Icon size={16} className="mt-0.5 shrink-0 text-[#FDBA74]" />
      <span className="min-w-0 flex-1">
        <a href={lookUp(p, town)} target="_blank" rel="noreferrer" data-testid={`beach-food-link-${i}`} className="block truncate text-sm hover:text-[#7DD3FC]">{p.name}</a>
        <span className="block truncate font-mono text-[10px] text-[#8BA2B9]">{[p.kind, p.cuisine, `${walk(p.km)} min walk`, p.outdoor ? "outdoor seats" : null].filter(Boolean).join(" · ")}</span>
        <span className="mt-1 block empty:hidden"><OpenTag hours={p.hours} offset={offset} testId={`beach-food-open-${i}`} /></span>
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          {p.website
            ? <a href={p.website} target="_blank" rel="noreferrer" data-testid={`beach-food-website-${i}`} className={pill}><Globe size={10} /> website</a>
            : <a href={webSearch(p, town)} target="_blank" rel="noreferrer" data-testid={`beach-food-find-website-${i}`} className={pill}><Search size={10} /> find website</a>}
          <a href={directionsUrl(p.lat, p.lon, p.name)} target="_blank" rel="noreferrer" data-testid={`beach-food-directions-${i}`} className={pill}><Navigation size={10} /> directions</a>
          <a href={lookUp(p, town)} target="_blank" rel="noreferrer" data-testid={`beach-food-reviews-${i}`} className={pill}><ExternalLink size={10} /> reviews</a>
        </span>
      </span>
    </li>
  );
}

export function BeachFood({ slug, name, area, lat, lon }: { slug: string; name: string; area: string; lat: number; lon: number }) {
  const w = useWeather(lat, lon);
  const town = area.split(",")[0]?.trim() || "";
  const [items, setItems] = useState<Place[] | null | undefined>(undefined);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    setItems(undefined);
    const load = (tries: number): Promise<unknown> => api<{ items: Place[] }>(`/beach-pages/${slug}/food`)
      .then((r) => live && setItems(r.items))
      .catch(() => (tries > 0 ? new Promise((ok) => setTimeout(ok, 5000)).then(() => live && load(tries - 1)) : live && setItems(null)));
    load(2);
    return () => { live = false; };
  }, [slug]);
  if (items === null) return null;
  return (
    <section data-testid="beach-food" className="mt-10 rounded-3xl border border-[#1E3A57] bg-[#0B1724]/80 p-5">
      <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#FDBA74]">pubs, cafés and restaurants near {name}</h2>
      {items === undefined ? <div className="mt-4 h-16 animate-pulse rounded-xl bg-[#102235]" />
        : items.length ? <><SunsetDrinks slug={slug} items={items} offset={w?.utc_offset_seconds} town={town} /><ul className="mt-4 grid gap-2 sm:grid-cols-2">{(all ? items : items.slice(0, 6)).map((p, i) => <Row key={`${p.lat},${p.lon}`} p={p} i={i} town={town} offset={w?.utc_offset_seconds} />)}</ul>
          {items.length > 6 && <button data-testid="beach-food-toggle" onClick={() => setAll(!all)} className="mt-3 min-h-10 font-mono text-[11px] text-[#FDBA74] hover:underline">{all ? "show fewer" : `show all ${items.length} places`}</button>}</>
        : <p data-testid="beach-food-none" className="mt-3 text-xs text-[#8BA2B9]">no pubs, cafés or restaurants are mapped within a short walk. bring a picnic</p>}
      <p className="mt-3 text-[10px] text-[#577390]">within about 900 m, from OpenStreetMap. opening hours change, so check before you go</p>
    </section>
  );
}
