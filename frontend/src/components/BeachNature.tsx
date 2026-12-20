import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bird, Leaf } from "lucide-react";
import { api } from "../lib/api";

interface Taxon { name: string; latin: string; group: string; count: number; url: string; photo: { url: string; credit: string | null; license: string | null } | null }
interface Nature { animals: Taxon[]; plants: Taxon[]; km?: number; error?: string }

function List({ items, kind }: { items: Taxon[]; kind: "animals" | "plants" }) {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {items.map((t, i) => (
        <li key={t.latin}>
          <a href={t.url} target="_blank" rel="noreferrer" data-testid={`beach-nature-${kind}-${i}`} className="group block overflow-hidden rounded-xl border border-[#1E3A57] bg-[#070F18]/60 transition-colors hover:border-[#4ADE80]/60">
            {t.photo ? <img src={t.photo.url} alt={t.name} loading="lazy" title={t.photo.credit || undefined} data-copyright={t.photo.credit || undefined} data-license={t.photo.license || undefined}
              className="h-24 w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : <span className="block h-24 bg-gradient-to-b from-[#14532D]/50 to-[#0E3A5C]" />}
            <span className="block p-2">
              <span className="block truncate text-sm font-semibold first-letter:uppercase group-hover:text-[#86EFAC]">{t.name}</span>
              <span className="block truncate font-mono text-[10px] italic text-[#8BA2B9]">{t.latin}</span>
              <span className="block font-mono text-[10px] text-[#577390]">{t.count} sighting{t.count === 1 ? "" : "s"}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function BeachNature({ slug, name }: { slug: string; name: string }) {
  const [n, setN] = useState<Nature | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { setN(null); api<Nature>(`/beach-pages/${slug}/nature`).then(setN).catch(() => setN({ animals: [], plants: [], error: "wildlife sightings are out of reach right now" })); }, [slug]);
  if (!n || (!n.animals.length && !n.plants.length && !n.error)) return null;
  return (
    <section data-testid="beach-nature" className="mt-10 rounded-3xl border border-[#4ADE80]/25 bg-[#0B1724]/80 p-5 backdrop-blur-xl">
      <h2 className="font-display text-lg font-semibold">wildlife and plants at {name}</h2>
      {n.error && !n.animals.length && <p className="mt-2 text-sm text-[#8BA2B9]">{n.error}</p>}
      {n.animals.length > 0 && <><p className="mt-4 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#86EFAC]"><Bird size={12} /> wildlife</p><List items={all ? n.animals : n.animals.slice(0, 6)} kind="animals" /></>}
      {n.plants.length > 0 && <><p className="mt-5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#86EFAC]"><Leaf size={12} /> plants and fungi</p><List items={all ? n.plants : n.plants.slice(0, 6)} kind="plants" /></>}
      {(n.animals.length > 6 || n.plants.length > 6) && <button data-testid="beach-nature-toggle" onClick={() => setAll(!all)} className="mt-3 font-mono text-[11px] text-[#86EFAC] hover:underline">{all ? "show fewer" : "show all species"}</button>}
      <Link to="/species" data-testid="beach-nature-species-search" className="mt-3 block font-mono text-[11px] text-[#86EFAC] hover:underline">search any animal or plant to see which beaches it lives at →</Link>
      <p className="mt-3 text-[10px] text-[#577390]">confirmed sightings within {n.km || 2} km from the iNaturalist community, most seen first. photos © each observer, licence shown on hover</p>
    </section>
  );
}
