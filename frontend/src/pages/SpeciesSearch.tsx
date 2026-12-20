import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import { api } from "../lib/api";

interface Taxon { id: number; name: string; latin: string; rank?: string; group?: string; count?: number; photo: { url: string; credit: string | null } | null }
interface Spot { slug: string; name: string; area: string; sightings: number; last: string | null }
interface Result { taxon: (Taxon & { wiki?: string | null; url: string }) | null; items: Spot[]; checked?: number; error?: string }

function Results({ id }: { id: number }) {
  const [r, setR] = useState<Result | null>(null);
  useEffect(() => { setR(null); api<Result>(`/species/${id}/beaches`).then(setR).catch(() => setR({ taxon: null, items: [], error: "species sightings are out of reach right now" })); }, [id]);
  if (!r) return <p data-testid="species-loading" className="mt-8 text-sm text-[#8BA2B9]">finding the beaches where it has been seen…</p>;
  if (r.error) return <p data-testid="species-error" className="mt-8 text-sm text-[#FCA5A5]">{r.error}</p>;
  return (
    <section data-testid="species-results" className="mt-8">
      {r.taxon && (
        <div className="flex gap-4">
          {r.taxon.photo && <img src={r.taxon.photo.url} alt={r.taxon.name} title={r.taxon.photo.credit || undefined} data-copyright={r.taxon.photo.credit || undefined} className="h-28 w-36 shrink-0 rounded-xl object-cover" />}
          <div>
            <h2 data-testid="species-name" className="font-display text-2xl font-semibold first-letter:uppercase">{r.taxon.name}</h2>
            <p className="font-mono text-xs italic text-[#8BA2B9]">{r.taxon.latin}</p>
            {r.taxon.wiki && <p className="mt-2 text-sm text-[#C9DCEC]">{r.taxon.wiki}</p>}
            <a href={r.taxon.url} target="_blank" rel="noreferrer" className="font-mono text-[11px] text-[#7DD3FC] hover:underline">iNaturalist</a>
          </div>
        </div>
      )}
      <h3 className="mt-8 font-mono text-[10px] uppercase tracking-[0.25em] text-[#86EFAC]">{r.items.length ? `seen at ${r.items.length} beaches` : "no beach sightings found"}</h3>
      <ol className="mt-3 divide-y divide-[#1E3A57]">{r.items.map((s, i) => (
        <li key={s.slug}><Link to={`/beach/${s.slug}`} data-testid={`species-beach-${i}`} className="group flex items-baseline gap-3 py-2">
          <span className="w-6 font-mono text-xs text-[#4ADE80]">{i + 1}</span>
          <span className="min-w-0 flex-1"><span className="block font-semibold group-hover:text-[#86EFAC]">{s.name}</span><span className="block truncate text-xs text-[#8BA2B9]">{s.area}</span></span>
          <span className="text-right font-mono text-[11px] text-[#C9DCEC]">{s.sightings} sighting{s.sightings === 1 ? "" : "s"}{s.last && <span className="block text-[10px] text-[#577390]">last {s.last}</span>}</span>
        </Link></li>
      ))}</ol>
      <p className="mt-4 text-[10px] text-[#577390]">from {r.checked} of the most-confirmed iNaturalist sightings worldwide, matched to beaches within 2 km. photos © each observer</p>
    </section>
  );
}

export default function SpeciesSearch() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  const [hits, setHits] = useState<Taxon[]>([]);
  const taxon = Number(params.get("taxon")) || null;
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => api<{ items: Taxon[] }>(`/species/search?q=${encodeURIComponent(q.trim())}`).then((r) => setHits(r.items)).catch(() => setHits([])), 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => { document.title = "Species search: which beaches has it been seen at? · Tide"; }, []);
  return (
    <main className="min-h-screen bg-[#070F18] px-5 py-10 text-[#E6F0F8] sm:px-10">
      <div className="mx-auto max-w-3xl">
        <Link to="/" data-testid="species-home" className="inline-flex items-center gap-1 font-mono text-xs text-[#7DD3FC] hover:underline"><ArrowLeft size={13} /> Tide</Link>
        <h1 className="mt-6 font-display text-4xl font-bold sm:text-5xl">which beaches?</h1>
        <p className="mt-2 text-sm text-[#8BA2B9]">search any animal or plant and see the beaches where it has been seen</p>
        <label className="mt-6 flex items-center gap-2 rounded-full border border-[#1E3A57] bg-[#0B1724] px-4 py-3 focus-within:border-[#4ADE80]">
          <Search size={16} className="text-[#8BA2B9]" />
          <input data-testid="species-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="puffin, grey seal, sea holly…" className="w-full bg-transparent text-sm outline-none placeholder:text-[#577390]" />
        </label>
        {hits.length > 0 && !(taxon && hits.some((h) => h.id === taxon)) && (
          <ul data-testid="species-suggestions" className="mt-2 overflow-hidden rounded-2xl border border-[#1E3A57] bg-[#0B1724]">
            {hits.map((h, i) => (
              <li key={h.id}><button data-testid={`species-option-${i}`} onClick={() => { setParams({ taxon: String(h.id), q }); setHits([h]); }}
                className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-[#102235]">
                {h.photo ? <img src={h.photo.url} alt="" className="h-9 w-9 rounded-md object-cover" /> : <span className="h-9 w-9 rounded-md bg-[#14532D]/50" />}
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold first-letter:uppercase">{h.name}</span><span className="block font-mono text-[10px] italic text-[#8BA2B9]">{h.latin}{h.rank ? ` · ${h.rank}` : ""}</span></span>
                <span className="font-mono text-[10px] text-[#577390]">{(h.count || 0).toLocaleString()} sightings</span>
              </button></li>
            ))}
          </ul>
        )}
        {taxon && <Results id={taxon} />}
      </div>
    </main>
  );
}
