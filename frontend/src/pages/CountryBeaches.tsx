import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Search, TreePalm } from "lucide-react";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Tides, tidesFor } from "../lib/tides";
import { Logo } from "../components/Logo";
import { TideLoader } from "../components/TideLoader";

interface Item { slug: string; name: string; area: string; lat: number; lon: number }

export const countryOf = (area: string) => area.split(",").pop()?.trim() || "elsewhere";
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

export default function CountryBeaches() {
  const { country = "" } = useParams();
  const [items, setItems] = useState<Item[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    api<{ items: Item[] }>("/beach-pages").then((r) => setItems(r.items.filter((b) => countrySlug(countryOf(b.area)) === country))).catch(() => setItems([]));
  }, [country]);
  const name = items?.length ? countryOf(items[0].area) : country.replace(/-/g, " ");
  usePageMeta(`Beach tide times in ${name} today · Tide`, `Today's high and low tides for beaches in ${name}, with sea temperature, waves and the best time to swim.`, `/beaches/${country}`);
  if (items === null) return <TideLoader full label="Looking along the coast" />;
  const shown = items.filter((b) => `${b.name} ${b.area}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div data-testid="country-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Back to Tide"><Logo /></Link>
          <Link to="/beaches" data-testid="country-back-link" className="flex items-center gap-1.5 font-mono text-xs text-[#8BA2B9] hover:text-[#F0F9FF]"><ArrowLeft size={13} /> all countries</Link>
        </div>
        <p className="mt-12 font-mono text-xs tracking-[0.3em] text-[#38BDF8]">tide times today</p>
        <h1 data-testid="country-name" className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">beaches in {name}</h1>
        <p className="mt-3 text-sm text-[#8BA2B9]">{items.length} beaches · times are local to each beach</p>
        {items.length > 0 ? (
          <>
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
                      <span className="block font-semibold group-hover:text-[#7DD3FC]">{b.name}</span>
                      <span className="mb-1 block truncate text-[11px] text-[#8BA2B9]">{b.area.split(",").slice(0, -1).join(",")}</span>
                      <TodayTides lat={b.lat} lon={b.lon} slug={b.slug} />
                    </span>
                    <ArrowRight size={15} className="shrink-0 text-[#7DD3FC] transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
              {!shown.length && <li data-testid="country-search-empty" className="px-5 py-6 text-sm text-[#8BA2B9]">no beaches match "{q}"</li>}
            </ul>
          </>
        ) : (
          <p data-testid="country-empty" className="mt-8 text-sm text-[#C9DCEC]">no beaches here yet. <Link to="/" className="text-[#7DD3FC] hover:underline">search for one</Link> to add it</p>
        )}
      </div>
    </div>
  );
}
