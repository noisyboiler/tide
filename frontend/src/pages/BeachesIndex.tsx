import { TopTowns } from "./TownTides";
import { CollectionCards } from "../components/CollectionCards";
import { CountryCountMap } from "../components/CountryCountMap";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Flame, Sparkles, Thermometer } from "lucide-react";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Logo } from "../components/Logo";
import { ScoreRing, SwimScore } from "../components/SwimScore";

interface Item { slug: string; name: string; area: string; views?: number }
interface Place { name: string; slug: string; count: number; status: "un" | "observer" | "territory"; of?: string; regions: { name: string; slug: string; count: number }[] }
interface Highlights { warmest: (Item & { water_temp: number })[]; top_scores: (Item & { score: SwimScore })[] }

function SwimScores({ top }: { top: Highlights["top_scores"] }) {
  if (!top.length) return null;
  return (
    <section data-testid="swim-scores" className="mt-10">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#34D399]"><Sparkles size={13} /> perfect swim score</h2>
      <ol className="mt-3 grid gap-3 sm:grid-cols-2">
        {top.map((b, i) => (
          <li key={b.slug}>
            <Link to={`/beach/${b.slug}`} data-testid={`swim-score-${b.slug}`} style={{ animationDelay: `${i * 60}ms` }}
              className="tide-rise group flex items-center gap-4 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/80 p-4 transition-colors hover:border-[#34D399]">
              <ScoreRing score={b.score.score} />
              <span className="min-w-0">
                <span className="block truncate font-display font-semibold group-hover:text-[#A7F3D0]">{b.name}</span>
                <span className="block truncate text-[11px] text-[#8BA2B9]">{b.area}</span>
                <span className="mt-1 block font-mono text-[10px] text-[#C9DCEC]">sea {Math.round(b.score.water_temp)}°C · waves {b.score.wave_height.toFixed(1)} m · {b.score.daylight} h daylight</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-2 font-mono text-[10px] text-[#577390]">out of 100: 40% warm water, 40% small waves, 20% daylight today · a forecast, not a safety check</p>
    </section>
  );
}

function Warmest({ warm }: { warm: Highlights["warmest"] }) {
  if (!warm.length) return null;
  return (
    <section data-testid="warmest-beaches" className="mt-10">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#FBBF24]"><Thermometer size={13} /> warmest water today</h2>
      <ol className="mt-3 grid gap-3 sm:grid-cols-3">
        {warm.map((b, i) => (
          <li key={b.slug}>
            <Link to={`/beach/${b.slug}`} data-testid={`warmest-beach-${b.slug}`} style={{ animationDelay: `${i * 60}ms` }}
              className="tide-rise group flex items-center gap-3 rounded-2xl border border-[#1E3A57] bg-[#0B1724]/80 p-4 transition-colors hover:border-[#FBBF24]">
              <span className="w-14 shrink-0 font-display text-2xl font-bold text-[#FBBF24]">{Math.round(b.water_temp)}°</span>
              <span className="min-w-0">
                <span className="block truncate font-display font-semibold group-hover:text-[#FDE68A]">{b.name}</span>
                <span className="block truncate text-[11px] text-[#8BA2B9]">{b.area}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-2 font-mono text-[10px] text-[#577390]">sea surface temperature, updated through the day</p>
    </section>
  );
}

interface NoBeach { name: string; landlocked: boolean; observer: boolean }

function WithoutBeaches({ list }: { list: NoBeach[] }) {
  if (!list.length) return null;
  return (
    <section data-testid="countries-without-beaches" className="mt-14">
      <h2 className="font-display text-2xl font-semibold">countries without beaches <span className="font-mono text-xs text-[#8BA2B9]">{list.length}</span></h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">UN member and observer states with no beaches on Tide yet. most have no coast, but some lakes and rivers may have beaches we haven't found</p>
      <ul className="mt-5 flex flex-wrap gap-2">{list.map((c) => (
        <li key={c.name} data-testid={`no-beach-country-${c.name.toLowerCase().replace(/[^a-z]+/g, "-")}`} className="rounded-full border border-[#1E3A57] bg-[#0B1724]/70 px-3 py-1.5 text-sm text-[#C9DCEC]">
          {c.name}{c.landlocked && <span className="ml-1.5 font-mono text-[10px] text-[#8BA2B9]">landlocked</span>}{c.observer && <span className="ml-1.5 font-mono text-[10px] text-[#8BA2B9]">UN observer</span>}
        </li>))}</ul>
    </section>
  );
}

function Countries({ places }: { places: Place[] }) {
  const un = places.filter((c) => c.status !== "territory");
  const other = places.filter((c) => c.status === "territory" && c.slug);
  return (
    <>
      <h2 data-testid="beaches-un-heading" className="mt-12 font-display text-2xl font-semibold">countries <span className="font-mono text-xs text-[#8BA2B9]">{un.length} UN member and observer states</span></h2>
      <PlaceGrid places={un} />
      <h2 data-testid="beaches-territories-heading" className="mt-14 font-display text-2xl font-semibold">territories and other places <span className="font-mono text-xs text-[#8BA2B9]">{other.length}</span></h2>
      <p className="mt-1 text-xs text-[#8BA2B9]">overseas territories, dependencies and places that are not UN member states</p>
      <PlaceGrid places={other} />
    </>
  );
}

function PlaceGrid({ places }: { places: Place[] }) {
  return (
    <div className="mt-6 grid gap-8 sm:grid-cols-2">
      {places.map((c) => (
        <section key={c.slug}>
          <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#38BDF8]">
            <Link to={`/beaches/${c.slug}`} data-testid={`country-link-${c.slug}`} className="hover:text-[#7DD3FC] hover:underline">{c.name} · {c.count.toLocaleString()} beaches →</Link>
            {c.status === "observer" && <span data-testid={`country-status-${c.slug}`} className="ml-2 normal-case tracking-normal text-[#8BA2B9]">UN observer state</span>}
            {c.status === "territory" && <span data-testid={`country-status-${c.slug}`} className="ml-2 normal-case tracking-normal text-[#8BA2B9]">{c.of ? `territory of ${c.of}` : "not a UN member"}</span>}
          </h2>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {c.regions.slice(0, 18).map((r) => (
              <li key={r.slug}>
                <Link to={`/beaches/${c.slug}/${r.slug}`} data-testid={`beaches-region-${c.slug}-${r.slug}`} className="text-sm text-[#C9DCEC] hover:text-[#7DD3FC]">
                  {r.name} <span className="font-mono text-[10px] text-[#577390]">{r.count}</span>
                </Link>
              </li>
            ))}
            {c.regions.length > 18 && <li><Link to={`/beaches/${c.slug}`} className="font-mono text-[11px] text-[#7DD3FC] hover:underline">+{c.regions.length - 18} more</Link></li>}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function BeachesIndex() {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [without, setWithout] = useState<NoBeach[]>([]);
  const [total, setTotal] = useState(0);
  const [popular, setPopular] = useState<Item[]>([]);
  const [hl, setHl] = useState<Highlights>({ warmest: [], top_scores: [] });
  useEffect(() => {
    api<{ countries: Place[]; popular: Item[]; total: number; without?: NoBeach[] }>("/beach-pages").then((r) => { setPlaces(r.countries); setWithout(r.without || []); setPopular(r.popular); setTotal(r.total); }).catch(() => setPlaces([]));
    api<Highlights>("/beach-highlights").then(setHl).catch(() => {});
  }, []);
  usePageMeta("Beach tide times around the world · Tide", "Tide times, sea temperature, waves and the best time to swim for beaches around the world.", "/beaches");
  return (
    <div data-testid="beaches-index" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-4xl">
        <Link to="/" aria-label="Back to Tide"><Logo /></Link>
        <h1 className="mt-12 font-display text-4xl font-bold tracking-tight sm:text-5xl">beaches</h1>
        <p className="mt-3 text-sm text-[#C9DCEC]"><span data-testid="beaches-total">{total ? `${total.toLocaleString()} beaches · ` : ""}</span>tide times, sea temperature and the best time to swim · <Link to="/tidal-walks" data-testid="beaches-tidal-walks-link" className="text-[#7DD3FC] hover:underline">tidal walks</Link> · <Link to="/sitemap" data-testid="beaches-sitemap-link" className="text-[#7DD3FC] hover:underline">beach list</Link></p>
        <CollectionCards />
        <CountryCountMap />
        {popular.length > 0 && (
          <section data-testid="popular-beaches" className="mt-10">
            <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#FF6B6B]"><Flame size={13} /> most visited</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {popular.map((b, i) => (
                <Link key={b.slug} to={`/beach/${b.slug}`} data-testid={`popular-beach-${b.slug}`}
                  className="tide-rise group rounded-2xl border border-[#1E3A57] bg-[#0B1724]/80 p-4 transition-colors hover:border-[#38BDF8]" style={{ animationDelay: `${i * 60}ms` }}>
                  <span className="font-mono text-[10px] text-[#577390]">#{i + 1}</span>
                  <span className="mt-1 block font-display font-semibold group-hover:text-[#7DD3FC]">{b.name}</span>
                  <span className="block truncate text-[11px] text-[#8BA2B9]">{b.area}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
        <SwimScores top={hl.top_scores} />
        <Warmest warm={hl.warmest} />
        {places === null ? <p className="mt-10 text-sm text-[#8BA2B9]">looking along the coast…</p> : <><TopTowns /><Countries places={places} /><WithoutBeaches list={without} /></>}
      </div>
    </div>
  );
}
