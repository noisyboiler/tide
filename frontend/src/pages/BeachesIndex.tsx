import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Flame, TreePalm } from "lucide-react";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Logo } from "../components/Logo";
import { countryOf as country, countrySlug } from "./CountryBeaches";

interface Item { slug: string; name: string; area: string; views?: number }


export default function BeachesIndex() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [popular, setPopular] = useState<Item[]>([]);
  useEffect(() => {
    api<{ items: Item[]; popular: Item[] }>("/beach-pages").then((r) => { setItems(r.items); setPopular(r.popular); }).catch(() => setItems([]));
  }, []);
  usePageMeta("Beach tide times around the world · Tide", "Tide times, sea temperature, waves and the best time to swim for beaches around the world.", "/beaches");
  const groups = (items || []).reduce<Record<string, Item[]>>((acc, b) => ((acc[country(b.area)] ||= []).push(b), acc), {});
  return (
    <div data-testid="beaches-index" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-4xl">
        <Link to="/" aria-label="Back to Tide"><Logo /></Link>
        <h1 className="mt-12 font-display text-4xl font-bold tracking-tight sm:text-5xl">beaches</h1>
        <p className="mt-3 text-sm text-[#C9DCEC]">tide times, sea temperature and the best time to swim. search for any beach on <Link to="/" className="text-[#7DD3FC] hover:underline">tide</Link> to add it here</p>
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
        {items === null ? <p className="mt-10 text-sm text-[#8BA2B9]">looking along the coast…</p> : (
          <div className="mt-10 grid gap-8 sm:grid-cols-2">
            {Object.keys(groups).sort().map((c) => (
              <section key={c}>
                <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#38BDF8]">
                  <Link to={`/beaches/${countrySlug(c)}`} data-testid={`country-link-${countrySlug(c)}`} className="hover:text-[#7DD3FC] hover:underline">{c} · tides today →</Link>
                </h2>
                <ul className="mt-2 space-y-1">
                  {groups[c].map((b) => (
                    <li key={b.slug}>
                      <Link to={`/beach/${b.slug}`} data-testid={`beaches-link-${b.slug}`} className="group flex items-baseline gap-2 text-sm hover:text-[#7DD3FC]">
                        <TreePalm size={12} className="shrink-0 text-[#577390] group-hover:text-[#38BDF8]" /><span className="shrink-0">{b.name}</span>
                        <span className="truncate text-[11px] text-[#577390]">{b.area.split(",").slice(0, -1).join(",")}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
