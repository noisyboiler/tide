import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { TreePalm } from "lucide-react";
import { api } from "../lib/api";
import { usePageMeta } from "../lib/seo";
import { Logo } from "../components/Logo";

interface Item { slug: string; name: string; area: string }

const country = (area: string) => area.split(",").pop()?.trim() || "elsewhere";

export default function BeachesIndex() {
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => { api<{ items: Item[] }>("/beach-pages").then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  usePageMeta("Beach tide times around the world · Tide", "Tide times, sea temperature, waves and the best time to swim for beaches around the world.", "/beaches");
  const groups = (items || []).reduce<Record<string, Item[]>>((acc, b) => ((acc[country(b.area)] ||= []).push(b), acc), {});
  return (
    <div data-testid="beaches-index" className="min-h-screen bg-[#070F18] px-6 py-10 text-[#F0F9FF]">
      <div className="mx-auto max-w-4xl">
        <Link to="/" aria-label="Back to Tide"><Logo /></Link>
        <h1 className="mt-12 font-display text-4xl font-bold tracking-tight sm:text-5xl">beaches</h1>
        <p className="mt-3 text-sm text-[#C9DCEC]">tide times, sea temperature and the best time to swim. search for any beach on <Link to="/" className="text-[#7DD3FC] hover:underline">tide</Link> to add it here</p>
        {items === null ? <p className="mt-10 text-sm text-[#8BA2B9]">looking along the coast…</p> : (
          <div className="mt-10 grid gap-8 sm:grid-cols-2">
            {Object.keys(groups).sort().map((c) => (
              <section key={c}>
                <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#38BDF8]">{c}</h2>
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
