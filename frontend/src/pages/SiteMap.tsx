import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Logo } from "../components/Logo";
import { countryOf, countrySlug, regionOf } from "./CountryBeaches";

interface Item { slug: string; name: string; area: string }

const PAGES: [string, string][] = [["/", "home"], ["/beaches", "all beaches"], ["/map", "coast map"], ["/tidal-walks", "tidal walks"], ["/privacy", "privacy policy"], ["/data-deletion", "delete your data"]];
const link = "hover:text-[#7DD3FC] hover:underline";

export default function SiteMap() {
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => { api<{ items: Item[] }>("/beach-pages").then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  usePageMeta("Site map · Tide", "Every page on Tide: countries, regions and beaches with tide times, sea temperature and swim scores.", "/sitemap");
  const tree: Record<string, Record<string, Item[]>> = {};
  (items || []).forEach((b) => { ((tree[countryOf(b.area)] ||= {})[regionOf(b.area) || "other"] ||= []).push(b); });
  return (
    <div data-testid="sitemap-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-4xl">
        <Link to="/" aria-label="Back to Tide"><Logo /></Link>
        <h1 className="mt-12 font-display text-4xl font-bold tracking-tight sm:text-5xl">site map</h1>
        <p className="mt-3 text-sm text-[#8BA2B9]">every page on tide{items ? ` · ${items.length} beaches in ${Object.keys(tree).length} countries` : ""}</p>
        <section className="mt-10">
          <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#38BDF8]">pages</h2>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {PAGES.map(([to, label]) => <li key={to}><Link to={to} data-testid={`sitemap-page-${label.replace(/\s+/g, "-")}`} className={link}>{label}</Link></li>)}
          </ul>
        </section>
        {items === null ? <p className="mt-10 text-sm text-[#8BA2B9]">looking along the coast…</p> : Object.keys(tree).sort().map((c) => (
          <section key={c} className="mt-10" data-testid={`sitemap-country-${countrySlug(c)}`}>
            <h2 className="font-display text-xl font-semibold"><Link to={`/beaches/${countrySlug(c)}`} className={link}>{c}</Link></h2>
            <div className="mt-3 grid gap-6 sm:grid-cols-2">
              {Object.keys(tree[c]).sort().map((r) => (
                <div key={r}>
                  {r === "other" ? <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#577390]">other</p>
                    : <Link to={`/beaches/${countrySlug(c)}/${countrySlug(r)}`} className={`font-mono text-[11px] uppercase tracking-[0.2em] text-[#38BDF8] ${link}`}>{r}</Link>}
                  <ul className="mt-1.5 space-y-0.5 text-sm text-[#C9DCEC]">
                    {tree[c][r].map((b) => <li key={b.slug}><Link to={`/beach/${b.slug}`} data-testid={`sitemap-beach-${b.slug}`} className={link}>{b.name}</Link></li>)}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
