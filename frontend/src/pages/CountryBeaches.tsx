import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Search, TreePalm, Waves } from "lucide-react";
import { SewageBadge } from "../components/SewageBadge";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Tides, tidesFor } from "../lib/tides";
import { Logo } from "../components/Logo";
import { TideLoader } from "../components/TideLoader";
import { WeekendForecast } from "../components/WeekendForecast";
import { RegionMap } from "../components/RegionMap";
import { League } from "../components/BeachLeague";

interface Item { slug: string; name: string; area: string; lat: number; lon: number; inland?: boolean }
const PAGE_SIZE = 150;
const spread = (items: Item[], n = 60) => (items.length <= n ? items : Array.from({ length: n }, (_, i) => items[Math.floor((i * items.length) / n)])).map((b) => b.slug);

export const countryOf = (area: string) => area.split(",").pop()?.trim() || "elsewhere";
export const regionOf = (area: string) => { const p = area.split(",").map((x) => x.trim()); return p.length >= 2 ? p[p.length - 2] : ""; };
export const countrySlug = (c: string) => c.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function TodayTides({ lat, lon, slug }: { lat: number; lon: number; slug: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [t, setT] = useState<Tides | null | undefined>(undefined);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      tidesFor(lat, lon).then(setT);
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [lat, lon]);
  return (
    <span ref={box} data-testid={`country-tides-${slug}`} className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#C9DCEC]">
      {t === undefined && <span className="h-3 w-48 animate-pulse rounded bg-[#102235]" />}
      {t === null && <span className="text-[#577390]">tides out of reach</span>}
      {t && t.events.map((e) => (
        <span key={e.time}><span className={e.type === "high" ? "text-[#7DD3FC]" : "text-[#8BA2B9]"}>{e.type === "high" ? "↑ high" : "↓ low"}</span> {e.time}</span>
      ))}
      {t && !t.events.length && <span className="text-[#577390]">no clear tides today</span>}
    </span>
  );
}

interface Calm { slug: string; name: string; area: string; wave_height: number; water_temp?: number | null; rating: string }

function CalmestBeach({ slugs, place }: { slugs: string[]; place: string }) {
  const [c, setC] = useState<Calm | null>(null);
  const key = slugs.join(",");
  useEffect(() => {
    setC(null);
    if (key) api<{ beach: Calm | null }>(`/calmest?slugs=${encodeURIComponent(key)}`).then((r) => setC(r.beach)).catch(() => {});
  }, [key]);
  if (!c) return null;
  return (
    <Link to={`/beach/${c.slug}`} data-testid="calmest-beach" className="tide-rise group mt-8 flex items-center gap-4 rounded-2xl border border-[#34D399]/40 bg-gradient-to-r from-[#34D399]/10 to-transparent px-5 py-4 transition-colors hover:border-[#34D399]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#34D399]/15"><Waves size={18} className="text-[#6EE7B7]" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[#6EE7B7]">calmest in {place} right now</span>
        <span data-testid="calmest-beach-name" className="block truncate font-display text-lg font-semibold group-hover:text-[#A7F3D0]">{c.name}</span>
        <span className="block font-mono text-[11px] text-[#C9DCEC]">{c.rating} · waves {c.wave_height.toFixed(1)} m{c.water_temp != null ? ` · sea ${Math.round(c.water_temp)}°C` : ""}</span>
      </span>
      <ArrowRight size={16} className="shrink-0 text-[#6EE7B7] transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export default function CountryBeaches() {
  const { country = "", region } = useParams();
  const [items, setItems] = useState<Item[] | null>(null);
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  useEffect(() => {
    setItems(null);
    setLimit(PAGE_SIZE);
    api<{ items: Item[] }>(`/beach-pages?country=${encodeURIComponent(country)}${region ? `&region=${encodeURIComponent(region)}` : ""}`)
      .then((r) => setItems(r.items))
      .catch(() => setItems([]));
  }, [country, region]);
  const countryName = items?.length ? countryOf(items[0].area) : country.replace(/-/g, " ");
  const name = region ? (items?.length ? regionOf(items[0].area) : region.replace(/-/g, " ")) : countryName;
  const regions = region || !items ? [] : Object.entries(items.reduce<Record<string, number>>((a, b) => { const r = regionOf(b.area); if (r) a[r] = (a[r] || 0) + 1; return a; }, {})).sort();
  const lake = !!items?.length && items.every((b) => b.inland);
  const where = region ? `${name}, ${countryName}` : name;
  usePageMeta(lake ? `Lake beaches in ${where} · Tide` : `Beach tide times in ${where} today · Tide`,
    lake ? `Lake and river beaches in ${where}, with water temperature, weather, wind and the best time to swim.` : `Today's high and low tides for beaches in ${where}, with sea temperature, waves and the best time to swim.`,
    `/beaches/${country}${region ? `/${region}` : ""}`);
  if (items === null) return <TideLoader full label="Looking along the coast" />;
  const matched = items.filter((b) => `${b.name} ${b.area}`.toLowerCase().includes(q.trim().toLowerCase()));
  const shown = matched.slice(0, limit);
  return (
    <div data-testid="country-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Back to Tide"><Logo /></Link>
          <Link to={region ? `/beaches/${country}` : "/beaches"} data-testid="country-back-link" className="flex items-center gap-1.5 font-mono text-xs text-[#8BA2B9] hover:text-[#F0F9FF]">
            <ArrowLeft size={13} /> {region ? `all of ${countryName}` : "all countries"}
          </Link>
        </div>
        <p data-testid="country-eyebrow" className="mt-12 font-mono text-xs tracking-[0.3em] text-[#38BDF8]">{lake ? "lake beaches" : "tide times today"}</p>
        <h1 data-testid="country-name" className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">beaches in {name}</h1>
        <p className="mt-3 text-sm text-[#8BA2B9]">{region && `${countryName} · `}{items.length.toLocaleString()} {lake ? "lake and river beaches · no sea tides here" : "beaches · times are local to each beach"}</p>
        {region && items.length > 0 && <RegionMap pins={items} />}
        {regions.length > 1 && (
          <League testid="region-league" className="mt-6" title={`region league · ${countryName}`} unit="regions"
            summary={`${items.length.toLocaleString()} beaches · ${regions.length} regions`}
            rows={regions.map(([r, n]) => ({ name: r, slug: countrySlug(r), count: n, to: `/beaches/${country}/${countrySlug(r)}` }))} />
        )}
        {items.length > 0 ? (
          <>
            <CalmestBeach slugs={spread(items)} place={name} />
            <WeekendForecast slugs={spread(items)} place={name} />
            <label className="mt-8 flex max-w-md items-center gap-3 rounded-full border border-[#1E3A57] bg-[#0B1724] px-5 py-3 focus-within:border-[#38BDF8]">
              <Search size={16} className="text-[#7DD3FC]" />
              <input data-testid="country-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`search beaches in ${name}`}
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#577390]" />
            </label>
            <ul className="mt-6 divide-y divide-[#1E3A57]/70 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/60">
              {shown.map((b) => (
                <li key={b.slug}>
                  <Link to={`/beach/${b.slug}`} data-testid={`country-beach-${b.slug}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-[#102235]/60">
                    <TreePalm size={16} className="shrink-0 text-[#38BDF8]" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 font-semibold group-hover:text-[#7DD3FC]">{b.name}<SewageBadge slug={b.slug} testId={`country-beach-sewage-${b.slug}`} /></span>
                      <span className="mb-1 block truncate text-[11px] text-[#8BA2B9]">{b.area.split(",").slice(0, -1).join(",")}</span>
                      <TodayTides lat={b.lat} lon={b.lon} slug={b.slug} />
                    </span>
                    <ArrowRight size={15} className="shrink-0 text-[#7DD3FC] transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
              {!shown.length && <li data-testid="country-search-empty" className="px-5 py-6 text-sm text-[#8BA2B9]">no beaches match "{q}"</li>}
            </ul>
            {matched.length > shown.length && (
              <button data-testid="country-show-more-btn" onClick={() => setLimit((l) => l + PAGE_SIZE)}
                className="mt-4 rounded-full border border-[#1E3A57] bg-[#0B1724] px-5 py-2 font-mono text-xs text-[#C9DCEC] transition-colors hover:border-[#38BDF8]">
                show more · {matched.length - shown.length} left
              </button>
            )}
          </>
        ) : (
          <p data-testid="country-empty" className="mt-8 text-sm text-[#C9DCEC]">no beaches here yet. <Link to="/" className="text-[#7DD3FC] hover:underline">search for one</Link> to add it</p>
        )}
      </div>
    </div>
  );
}
