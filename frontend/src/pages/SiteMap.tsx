import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Logo } from "../components/Logo";

interface Place { name: string; slug: string; count: number; regions: { name: string; slug: string; count: number }[] }

const PAGES: [string, string][] = [["/", "home"], ["/beaches", "all beaches"], ["/map", "explore coastlines"], ["/tidal-walks", "tidal walks"], ["/privacy", "privacy policy"], ["/data-deletion", "delete your data"]];
const link = "hover:text-[#7DD3FC] hover:underline";

export default function SiteMap() {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [total, setTotal] = useState(0);
  useEffect(() => { api<{ countries: Place[]; total: number }>("/beach-pages").then((r) => { setPlaces(r.countries); setTotal(r.total); }).catch(() => setPlaces([])); }, []);
  usePageMeta("Site map · Tide", "Every page on Tide: countries, regions and beaches with tide times, sea temperature and swim scores.", "/sitemap");
  return (
    <div data-testid="sitemap-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-4xl">
        <Link to="/" aria-label="Back to Tide"><Logo /></Link>
        <h1 className="mt-12 font-display text-4xl font-bold tracking-tight sm:text-5xl">site map</h1>
        <p className="mt-3 text-sm text-[#8BA2B9]">every page on tide{places ? ` · ${total.toLocaleString()} beaches in ${places.length} countries` : ""}</p>
        <section className="mt-10">
          <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#38BDF8]">pages</h2>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {PAGES.map(([to, label]) => <li key={to}><Link to={to} data-testid={`sitemap-page-${label.replace(/\s+/g, "-")}`} className={link}>{label}</Link></li>)}
          </ul>
        </section>
        {places === null ? <p className="mt-10 text-sm text-[#8BA2B9]">looking along the coast…</p> : places.map((c) => (
          <section key={c.slug} className="mt-10" data-testid={`sitemap-country-${c.slug}`}>
            <h2 className="font-display text-xl font-semibold"><Link to={`/beaches/${c.slug}`} className={link}>{c.name}</Link> <span className="font-mono text-xs text-[#577390]">{c.count}</span></h2>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#C9DCEC]">
              {c.regions.map((r) => (
                <li key={r.slug}><Link to={`/beaches/${c.slug}/${r.slug}`} data-testid={`sitemap-region-${c.slug}-${r.slug}`} className={link}>{r.name}</Link> <span className="font-mono text-[10px] text-[#577390]">{r.count}</span></li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
