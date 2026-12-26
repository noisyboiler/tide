import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Logo } from "../components/Logo";

interface Place { name: string; slug: string; count: number; status: "un" | "observer" | "territory"; regions: { name: string; slug: string; count: number }[] }

const PAGES: [string, string][] = [["/", "home"], ["/beaches", "all beaches"], ["/map", "world map"], ["/tidal-walks", "tidal walks"], ["/privacy", "privacy policy"], ["/data-deletion", "delete your data"]];
const link = "hover:text-[#7DD3FC] hover:underline";

export default function SiteMap() {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ slug: string; name: string; area: string }[]>([]);
  const term = q.trim().toLowerCase();
  useEffect(() => {
    if (term.length < 2) { setHits([]); return; }
    let live = true;
    const t = setTimeout(() => api<{ slug: string; name: string; area: string }[]>(`/beaches?q=${encodeURIComponent(term)}`).then((r) => live && setHits(r.slice(0, 8))).catch(() => {}), 300);
    return () => { live = false; clearTimeout(t); };
  }, [term]);
  const shown = (places || []).map((c) => {
    if (!term || c.name.toLowerCase().includes(term)) return c;
    const regions = c.regions.filter((r) => r.name.toLowerCase().includes(term));
    return regions.length ? { ...c, regions } : null;
  }).filter((c): c is Place => !!c);
  useEffect(() => { api<{ countries: Place[]; total: number }>("/beach-pages").then((r) => { setPlaces(r.countries); setTotal(r.total); }).catch(() => setPlaces([])); }, []);
  usePageMeta("Site map · Tide", "Every page on Tide: countries, regions and beaches with tide times, sea temperature and swim scores.", "/sitemap");
  return (
    <div data-testid="sitemap-page" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-4xl">
        <Link to="/" aria-label="Back to Tide"><Logo /></Link>
        <h1 className="mt-12 font-display text-4xl font-bold tracking-tight sm:text-5xl">site map</h1>
        <p className="mt-3 text-sm text-[#8BA2B9]">every page on tide{places ? ` · ${total.toLocaleString()} beaches in ${places.filter((c) => c.status !== "territory").length} countries and ${places.filter((c) => c.status === "territory" && c.slug).length} territories` : ""}</p>
        <input value={q} onChange={(e) => setQ(e.target.value)} data-testid="sitemap-filter-input" placeholder="filter by country, region or beach"
          className="mt-6 w-full max-w-md rounded-full border border-[#1E3A57] bg-[#0B1724] px-5 py-2.5 text-sm text-[#F0F9FF] placeholder:text-[#577390] focus:border-[#38BDF8] focus:outline-none" />
        {hits.length > 0 && <section data-testid="sitemap-beach-hits" className="mt-4">
          <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#38BDF8]">beaches</h2>
          <ul className="mt-2 space-y-1 text-sm">{hits.map((b) => <li key={b.slug}><Link to={`/beach/${b.slug}`} data-testid={`sitemap-beach-${b.slug}`} className={link}>{b.name}</Link> <span className="font-mono text-[10px] text-[#577390]">{b.area}</span></li>)}</ul>
        </section>}
        {!term && <section className="mt-10">
          <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#38BDF8]">pages</h2>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {PAGES.map(([to, label]) => <li key={to}><Link to={to} data-testid={`sitemap-page-${label.replace(/\s+/g, "-")}`} className={link}>{label}</Link></li>)}
          </ul>
        </section>}
        {places === null ? <p className="mt-10 text-sm text-[#8BA2B9]">looking along the coast…</p> : term && !shown.length && !hits.length ? <p data-testid="sitemap-no-match" className="mt-10 text-sm text-[#8BA2B9]">nothing matches "{q}"</p> : shown.map((c) => (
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
