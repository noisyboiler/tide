import { useEffect, useState } from "react";
import { Compass, Navigation } from "lucide-react";
import { api } from "../lib/api";
import { directionsUrl } from "../lib/directions";

interface Sight { name: string; kind: string; km: number; lat: number; lon: number; summary?: string; url?: string | null; website?: string | null }

function SightRow({ s, i }: { s: Sight; i: number }) {
  return (
    <li data-testid={`visitor-tip-${i}`} className="flex gap-3 rounded-2xl border border-[#1E3A57] bg-[#070F18]/60 p-4">
      <span className="font-display text-xl font-bold leading-6 text-[#38BDF8]/70">{i + 1}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{s.name}</span>
        <span className="block font-mono text-[10px] text-[#8BA2B9]">{s.kind} · {s.km} km</span>
        {s.summary && <span className="mt-1.5 line-clamp-2 block text-xs text-[#C9DCEC]">{s.summary}</span>}
        <span className="mt-2 flex gap-3 font-mono text-[10px]">
          {s.website && <a href={s.website} target="_blank" rel="noreferrer" data-testid={`visitor-tip-site-${i}`} className="text-[#7DD3FC] hover:text-white">website</a>}
          {s.url && <a href={s.url} target="_blank" rel="noreferrer" data-testid={`visitor-tip-wiki-${i}`} className="text-[#7DD3FC] hover:text-white">Wikipedia</a>}
          <a href={directionsUrl(s.lat, s.lon, s.name)} target="_blank" rel="noreferrer" data-testid={`visitor-tip-directions-${i}`} className="flex items-center gap-1 text-[#7DD3FC] hover:text-white"><Navigation size={10} /> directions</a>
        </span>
      </span>
    </li>
  );
}

export function VisitorTips({ slug, name }: { slug: string; name: string }) {
  const [items, setItems] = useState<Sight[] | null>(null);
  useEffect(() => { setItems(null); api<{ items: Sight[] }>(`/beach-pages/${slug}/visit`).then((r) => setItems(r.items)).catch(() => setItems([])); }, [slug]);
  if (!items?.length) return null;
  return (
    <section data-testid="visitor-tips" className="mt-10 rounded-3xl border border-[#38BDF8]/25 bg-[#0B1724]/80 p-5">
      <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-[#7DD3FC]"><Compass size={13} /> visiting {name}? worth seeing nearby</h2>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2">{items.map((s, i) => <SightRow key={`${s.name}${s.lat}`} s={s} i={i} />)}</ol>
      <p className="mt-3 text-[10px] text-[#577390]">museums, viewpoints, castles and sights within 10 km from OpenStreetMap, with Wikipedia descriptions. check opening times before you go</p>
    </section>
  );
}
